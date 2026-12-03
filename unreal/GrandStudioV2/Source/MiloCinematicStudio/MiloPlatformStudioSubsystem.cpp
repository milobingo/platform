#include "MiloPlatformStudioSubsystem.h"
#include "MiloShowDirector.h"
#include "MiloStudioLightRig.h"
#include "MiloGrandStudioDirector.h"
#include "Animation/SkeletalMeshActor.h"
#include "CineCameraActor.h"
#include "CineCameraComponent.h"
#include "Components/SceneCaptureComponent2D.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Components/SkeletalMeshComponent.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/PlayerController.h"
#include "Kismet/GameplayStatics.h"
#include "HttpModule.h"
#include "Dom/JsonObject.h"
#include "Dom/JsonValue.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"
#include "Misc/CommandLine.h"
#include "Misc/EngineVersion.h"
#include "Misc/FileHelper.h"
#include "Misc/Guid.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "HAL/FileManager.h"
#include "HAL/PlatformMisc.h"
#include "HAL/PlatformTime.h"

DEFINE_LOG_CATEGORY_STATIC(LogMiloPlatform, Log, All);
namespace
{
    bool ReadJson(const FString& Text, TSharedPtr<FJsonObject>& Result)
    {
        return Text.Len() <= 256 * 1024 && FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), Result) && Result.IsValid();
    }
    bool ReadVersion(const TSharedPtr<FJsonObject>& Obj, double& Game, double& Studio)
    {
        return Obj.IsValid() && Obj->TryGetNumberField(TEXT("game"), Game) && Obj->TryGetNumberField(TEXT("studio"), Studio) &&
            FMath::IsFinite(Game) && FMath::IsFinite(Studio) && Game >= 0 && Studio >= 0 && Game == FMath::FloorToDouble(Game) && Studio == FMath::FloorToDouble(Studio);
    }
    TSharedRef<FJsonObject> Version(double Game, double Studio)
    {
        const auto V = MakeShared<FJsonObject>(); V->SetNumberField(TEXT("game"), Game); V->SetNumberField(TEXT("studio"), Studio); return V;
    }
    bool IsUuid(const FString& Text) { FGuid G; return Text.Len() == 36 && FGuid::ParseExact(Text, EGuidFormats::DigitsWithHyphens, G); }
    template<typename T> T* FindActor(UWorld* World)
    {
        for (TActorIterator<T> It(World); It; ++It) if (IsValid(*It) && It->HasActorBegunPlay()) return *It;
        return nullptr;
    }
    template<typename T> TArray<FName> CameraNames(const TMap<FName, TObjectPtr<T>>& Map)
    {
        TArray<FName> Names; for (const auto& Pair : Map) if (IsValid(Pair.Value.Get())) Names.Add(Pair.Key); return Names;
    }
    FName AuthoredName(const TArray<FName>& Allowed, const FString& Text)
    {
        // Never intern an arbitrary untrusted command string as FName.
        for (FName Name : Allowed) if (Name.ToString().Equals(Text, ESearchCase::CaseSensitive)) return Name;
        return NAME_None;
    }
    TArray<TSharedPtr<FJsonValue>> Entries(const TArray<FName>& Names)
    {
        TArray<TSharedPtr<FJsonValue>> Result;
        for (FName Name : Names) { const auto V = MakeShared<FJsonObject>(); V->SetStringField(TEXT("id"), Name.ToString()); V->SetStringField(TEXT("label"), Name.ToString()); Result.Add(MakeShared<FJsonValueObject>(V)); }
        return Result;
    }
    const TArray<FName> LightCues = {TEXT("WarmIdle"), TEXT("Opening"), TEXT("Draw"), TEXT("Guest"), TEXT("Bingo"), TEXT("Finale")};
    const TArray<FName> SceneCues = {TEXT("opening"), TEXT("rules"), TEXT("round-change"), TEXT("pause"), TEXT("call"), TEXT("finale"), TEXT("end")};
    FName SceneLight(const FString& Name)
    {
        if (Name == TEXT("opening") || Name == TEXT("rules")) return TEXT("Opening");
        if (Name == TEXT("spin") || Name == TEXT("drawing")) return TEXT("Draw");
        if (Name == TEXT("call")) return TEXT("Guest");
        if (Name == TEXT("winner") || Name == TEXT("checking")) return TEXT("Bingo");
        if (Name == TEXT("finale")) return TEXT("Finale");
        return TEXT("WarmIdle");
    }
}

bool UMiloPlatformStudioSubsystem::ShouldCreateSubsystem(UObject* Outer) const
{
    return Super::ShouldCreateSubsystem(Outer) && FParse::Param(FCommandLine::Get(), TEXT("MiloPlatformStudio")) && !FParse::Param(FCommandLine::Get(), TEXT("MiloStandaloneRehearsal"));
}
bool UMiloPlatformStudioSubsystem::DoesSupportWorldType(EWorldType::Type Type) const { return Type == EWorldType::Game || Type == EWorldType::PIE || Type == EWorldType::GamePreview; }
void UMiloPlatformStudioSubsystem::Initialize(FSubsystemCollectionBase& Collection)
{
    Super::Initialize(Collection);
    NativeInstance = FGuid::NewGuid().ToString(EGuidFormats::DigitsWithHyphensLower);
    bReady = LoadConfiguration();
    if (!bReady) UE_LOG(LogMiloPlatform, Error, TEXT("Platform bridge configuration unavailable. Local game controls remain disabled."));
}
void UMiloPlatformStudioSubsystem::Deinitialize()
{
    bStopping = true;
    DisconnectPresentation();
    if (Request.IsValid()) { Request->OnProcessRequestComplete().Unbind(); Request->CancelRequest(); Request.Reset(); }
    if (PreviewCapture) { PreviewCapture->DestroyComponent(); PreviewCapture = nullptr; }
    PreviewTarget = nullptr;
    LocalToken.Empty();
    Super::Deinitialize();
}
TStatId UMiloPlatformStudioSubsystem::GetStatId() const { RETURN_QUICK_DECLARE_CYCLE_STAT(UMiloPlatformStudioSubsystem, STATGROUP_Tickables); }
bool UMiloPlatformStudioSubsystem::LoadConfiguration()
{
    FString Text; TSharedPtr<FJsonObject> Config;
    const FString Path = FPlatformMisc::GetEnvironmentVariable(TEXT("MILO_STUDIO_CONFIG_FILE"));
    if (Path.IsEmpty() || !FFileHelper::LoadFileToString(Text, *Path) || !ReadJson(Text, Config)) return false;
    FString TokenPath; double Port = 17858;
    if (!Config->TryGetStringField(TEXT("engineId"), EngineId) || !IsUuid(EngineId) || !Config->TryGetStringField(TEXT("gameId"), GameId) || !IsUuid(GameId) ||
        !Config->TryGetStringField(TEXT("environment"), Environment) || Environment.Len() > 200 || !Config->TryGetNumberField(TEXT("generation"), Generation) || Generation < 1 || Generation != FMath::FloorToDouble(Generation) ||
        !Config->TryGetStringField(TEXT("localTokenFile"), TokenPath)) return false;
    Config->TryGetNumberField(TEXT("port"), Port);
    if (Port < 1 || Port > 65535 || Port != FMath::FloorToDouble(Port)) return false;
    if (!FFileHelper::LoadFileToString(LocalToken, *TokenPath)) return false;
    LocalToken.TrimStartAndEndInline();
    if (LocalToken.Len() != 64) return false;
    for (TCHAR C : LocalToken) if (!FChar::IsHexDigit(C)) return false;
    Url = FString::Printf(TEXT("http://127.0.0.1:%d/bridge"), int32(Port));
    JournalPath = FPaths::Combine(FPaths::ProjectSavedDir(), FString::Printf(TEXT("MiloPlatform-%s-%.0f.json"), *GameId, Generation));
    return LoadJournal();
}
bool UMiloPlatformStudioSubsystem::ResolveActors()
{
    UWorld* W = GetWorld(); if (!W || !W->HasBegunPlay()) return false;
    if (!Director.IsValid()) Director = FindActor<AMiloShowDirector>(W);
    if (!Rig.IsValid()) Rig = FindActor<AMiloStudioLightRig>(W);
    if (!Grand.IsValid()) Grand = FindActor<AMiloGrandStudioDirector>(W);
    return Director.IsValid();
}
void UMiloPlatformStudioSubsystem::Tick(float DeltaTime)
{
    check(IsInGameThread());
    if (!bReady || bStopping || !ResolveActors()) return;
    UpdateLocalPreview();
    CheckMotions();
    if (bSnapshotSeen && FPlatformTime::Seconds() - LastGoodPacket > 3.5) DisconnectPresentation();
    if (Request.IsValid() || FPlatformTime::Seconds() < NextPoll) return;
    NextPoll = FPlatformTime::Seconds() + .5;
    SendNext();
}

TSharedRef<FJsonObject> UMiloPlatformStudioSubsystem::Capabilities() const
{
    const auto Result = MakeShared<FJsonObject>(); const auto D = Director.Get(); const auto G = Grand.Get(); const auto L = Rig.Get();
    Result->SetArrayField(TEXT("cameras"), Entries(CameraNames(D->Cameras)));
    TArray<FName> Moves;
    if (G) for (FName Name : CameraNames(G->CameraActors)) { const auto* A = D->Cameras.Find(Name); if (A && A->Get() == G->CameraActors.FindRef(Name).Get()) Moves.Add(Name); }
    Result->SetArrayField(TEXT("moves"), Entries(Moves));
    Result->SetArrayField(TEXT("lights"), Entries(L && L->BoundSpotCount > 0 ? LightCues : TArray<FName>{}));
    TArray<FName> Actors, Actions, Decor;
    if (IsValid(D->MiloActor.Get())) { Actors.Add(TEXT("milo")); Actions = D->GetAvailableMiloActions(); }
    if (G && IsValid(G->GuestActor.Get())) { Actors.Add(TEXT("guest")); Actions.Add(TEXT("GuestEntrance")); Actions.Add(TEXT("GuestExit")); }
    if (D->DeskActor) Decor.Add(TEXT("desk"));
    if (D->HatActor) Decor.Add(TEXT("hat"));
    if (D->WandActor) Decor.Add(TEXT("wand"));
    if (G && G->GuestDoorActors.ContainsByPredicate([](const TObjectPtr<AStaticMeshActor>& A){return IsValid(A.Get());})) Decor.Add(TEXT("guest-door"));
    Result->SetArrayField(TEXT("actors"), Entries(Actors)); Result->SetArrayField(TEXT("actions"), Entries(Actions));
    // Mouth shapes are driven exclusively by the existing programme-audio projection.
    TArray<FName> Expressions; for (FName Name : D->GetAvailableMiloMorphTargets()) if (!Name.ToString().Contains(TEXT("Viseme")) && !Name.ToString().Contains(TEXT("Jaw"))) Expressions.Add(Name);
    Result->SetArrayField(TEXT("expressions"), Entries(Expressions)); Result->SetArrayField(TEXT("decor"), Entries(Decor));
    if (G && G->bDoorBlocked) { auto Updated = Result->GetArrayField(TEXT("decor")); for (const auto& Entry : Updated) if (Entry->AsObject()->GetStringField(TEXT("id")) == TEXT("guest-door")) Entry->AsObject()->SetStringField(TEXT("label"),TEXT("Gastendeur · geblokkeerd")); Result->SetArrayField(TEXT("decor"),Updated); } Result->SetArrayField(TEXT("scenes"), Entries(SceneCues));
    for (const TCHAR* Key : {TEXT("preview"), TEXT("programme")}) { const auto Feed = MakeShared<FJsonObject>(); Feed->SetStringField(TEXT("kind"), TEXT("none")); Result->SetObjectField(Key, Feed); }
    TArray<FName> Functions;
    if (!CameraNames(D->Cameras).IsEmpty()) { Functions.Append({TEXT("camera.prepare"), TEXT("camera.take")}); }
    if (D->Cameras.Contains(TEXT("Wide"))) Functions.Add(TEXT("camera.reset"));
    if (!Moves.IsEmpty()) Functions.Add(TEXT("camera.move"));
    if (L && L->BoundSpotCount > 0) Functions.Append({TEXT("light.preset"), TEXT("light.intensity"), TEXT("light.pulse"), TEXT("light.mode")});
    if (!Actors.IsEmpty()) Functions.Append({TEXT("actor.action"), TEXT("actor.stop")});
    if (D->MiloActor) { Functions.Add(TEXT("actor.caption")); const auto Morphs = D->GetAvailableMiloMorphTargets(); if (!Expressions.IsEmpty()) Functions.Add(TEXT("actor.expression"));
        if (Morphs.Contains(TEXT("Gaze_Left")) && Morphs.Contains(TEXT("Gaze_Right")) && Morphs.Contains(TEXT("Gaze_Up")) && Morphs.Contains(TEXT("Gaze_Down"))) Functions.Add(TEXT("actor.look")); }
    if (!Decor.IsEmpty()) Functions.Add(TEXT("decor.visibility"));
    if (Decor.Contains(TEXT("guest-door"))) Functions.Add(TEXT("guest.door"));
    if (L && L->BoundSpotCount > 0) Functions.Add(TEXT("scene.cue"));
    TArray<FName> Effects;
    if (L && L->BoundSpotCount > 0) { Effects.Add(TEXT("light-pulse")); Functions.Add(TEXT("effect.play")); }
    Result->SetArrayField(TEXT("effects"), Entries(Effects));
    Result->SetArrayField(TEXT("functions"), Entries(Functions));
    return Result; // No monitor URL is advertised without an actual secured video/still producer.
}

void UMiloPlatformStudioSubsystem::SendNext()
{
    const auto Body = MakeShared<FJsonObject>();
    Body->SetStringField(TEXT("nativeInstance"), NativeInstance);
    Body->SetStringField(TEXT("engineId"), EngineId); Body->SetNumberField(TEXT("sequence"), ++Sequence);
    InFlightAction = !bSnapshotSeen ? TEXT("poll") : !PendingAcks.IsEmpty() ? TEXT("ack") : FPlatformTime::Seconds() - LastHeartbeat >= 2.0 ? TEXT("heartbeat") : TEXT("poll");
    Body->SetStringField(TEXT("action"), InFlightAction);
    if (InFlightAction == TEXT("ack"))
    {
        InFlightAck = PendingAcks[0]; Body->SetStringField(TEXT("commandId"), InFlightAck.Id); Body->SetStringField(TEXT("status"), InFlightAck.Status);
        if (!InFlightAck.Error.IsEmpty()) Body->SetStringField(TEXT("error"), InFlightAck.Error.Left(200));
        Body->SetObjectField(TEXT("appliedVersion"), Version(GameVersion, StudioVersion));
        if (InFlightAck.Status == TEXT("applied") && Director.IsValid()) { const auto PC = UGameplayStatics::GetPlayerController(this,0); const auto* Camera = Director->Cameras.Find(Director->ActiveCamera); if (PC && Camera && PC->GetViewTarget() == Camera->Get()) { const auto Observed = MakeShared<FJsonObject>(); Observed->SetStringField(TEXT("camera"),Director->ActiveCamera.ToString()); Body->SetObjectField(TEXT("observed"),Observed); } }
    }
    else if (InFlightAction == TEXT("heartbeat"))
    {
        Body->SetStringField(TEXT("build"), FString::Printf(TEXT("GrandStudioV2-platform-v1 / UE%s"), *FEngineVersion::Current().ToString()).Left(120));
        Body->SetObjectField(TEXT("capabilities"), Capabilities()); Body->SetObjectField(TEXT("appliedVersion"), Version(GameVersion, StudioVersion));
    }
    FString Json; FJsonSerializer::Serialize(Body, TJsonWriterFactory<>::Create(&Json));
    Request = FHttpModule::Get().CreateRequest(); Request->SetURL(Url); Request->SetVerb(TEXT("POST"));
    Request->SetHeader(TEXT("Content-Type"), TEXT("application/json")); Request->SetHeader(TEXT("Authorization"), TEXT("Bearer ") + LocalToken); Request->SetTimeout(7.f);
    Request->SetDelegateThreadPolicy(EHttpRequestDelegateThreadPolicy::CompleteOnGameThread);
    Request->SetContentAsString(Json); Request->OnProcessRequestComplete().BindUObject(this, &UMiloPlatformStudioSubsystem::OnComplete);
    if (!Request->ProcessRequest()) { Request.Reset(); NextPoll = FPlatformTime::Seconds() + 1; }
}
void UMiloPlatformStudioSubsystem::OnComplete(FHttpRequestPtr HttpRequest, FHttpResponsePtr Response, bool bSuccessful)
{
    check(IsInGameThread()); if (bStopping || Request != HttpRequest) return; Request.Reset();
    TSharedPtr<FJsonObject> Packet;
    if (!bSuccessful || !Response.IsValid() || Response->GetResponseCode() != 200 || !ReadJson(Response->GetContentAsString(), Packet) || !ApplyPacket(Packet))
    {
        if (Response.IsValid() && (Response->GetResponseCode() == 401 || Response->GetResponseCode() == 403)) { bReady = false; DisconnectPresentation(); UE_LOG(LogMiloPlatform, Warning, TEXT("Studio grant expired or revoked; pair again in this show.")); }
        if (Response.IsValid() && Response->GetResponseCode() == 409 && InFlightAction == TEXT("ack"))
        {
            // An expired/obsolete command must not head-of-line block a fresh snapshot after restart.
            PendingAcks.RemoveAll([this](const FAck& A){return A.Id == InFlightAck.Id;});
            DeferredCommands.Remove(InFlightAck.Id);
            UE_LOG(LogMiloPlatform, Warning, TEXT("A command ACK was not accepted; refresh the authoritative snapshot before any new action."));
        }
        NextPoll = FPlatformTime::Seconds() + 1; return;
    }
    if (InFlightAction == TEXT("ack"))
    {
        PendingAcks.RemoveAll([this](const FAck& A){return A.Id == InFlightAck.Id && A.Status == InFlightAck.Status;});
        if (InFlightAck.Status == TEXT("accepted"))
        {
            if (const auto* Deferred = DeferredCommands.Find(InFlightAck.Id))
            {
                const auto Command = *Deferred; DeferredCommands.Remove(InFlightAck.Id);
                double Now = 0; Packet->TryGetNumberField(TEXT("serverTime"), Now);
                ApplyCommand(Command, Now, true); // Only after the server has confirmed the accepted ACK.
            }
        }
    }
    if (InFlightAction == TEXT("heartbeat")) LastHeartbeat = FPlatformTime::Seconds();
    NextPoll = FPlatformTime::Seconds() + .15;
}

bool UMiloPlatformStudioSubsystem::ApplyPacket(const TSharedPtr<FJsonObject>& Packet)
{
    FString Show, Env; double Schema = 0, Gen = 0, ServerTime = 0;
    const TSharedPtr<FJsonObject>* Snap = nullptr; const TSharedPtr<FJsonObject>* Grant = nullptr;
    if (!Packet->TryGetNumberField(TEXT("version"), Schema) || Schema != 1 || !Packet->TryGetStringField(TEXT("gameId"), Show) || Show != GameId ||
        !Packet->TryGetStringField(TEXT("environment"), Env) || Env != Environment || !Packet->TryGetNumberField(TEXT("generation"), Gen) || Gen != Generation ||
        !Packet->TryGetNumberField(TEXT("serverTime"), ServerTime) || !Packet->TryGetObjectField(TEXT("snapshot"), Snap) || !Packet->TryGetObjectField(TEXT("grant"), Grant)) return false;
    FString Role; double Expiry = 0;
    if (!(*Grant)->TryGetStringField(TEXT("role"), Role) || Role != TEXT("engine") || !(*Grant)->TryGetNumberField(TEXT("expiresAt"), Expiry) || Expiry <= ServerTime) return false;
    const auto S = *Snap; const TSharedPtr<FJsonObject>* V = nullptr; double NewGame = 0, NewStudio = 0, Round = -1; FString NewEpoch;
    if (!S->TryGetStringField(TEXT("gameId"), Show) || Show != GameId || !S->TryGetStringField(TEXT("environment"), Env) || Env != Environment ||
        !S->TryGetNumberField(TEXT("generation"), Gen) || Gen != Generation || !S->TryGetNumberField(TEXT("schemaVersion"), Schema) || Schema != 1 ||
        !S->TryGetObjectField(TEXT("version"), V) || !ReadVersion(*V, NewGame, NewStudio) || NewGame < GameVersion || NewStudio < StudioVersion ||
        !S->TryGetNumberField(TEXT("roundIndex"), Round) || Round < -1 || Round > 3 || Round != FMath::FloorToDouble(Round) || !S->TryGetStringField(TEXT("epoch"), NewEpoch)) return false;
    const TArray<TSharedPtr<FJsonValue>>* Drawn = nullptr;
    if (!S->TryGetArrayField(TEXT("drawn"), Drawn) || Drawn->Num() > 75) return false;
    TArray<int32> Numbers; for (const auto& N : *Drawn) { double Value = 0; if (!N.IsValid() || !N->TryGetNumber(Value) || Value != FMath::FloorToDouble(Value) || Value < 1 || Value > 75 || Numbers.Contains(int32(Value))) return false; Numbers.Add(int32(Value)); }
    double Last = 0; const auto* LastField = S->Values.Find(TEXT("lastNumber")); if (!LastField) return false;
    if ((*LastField)->Type != EJson::Null && (!(*LastField)->TryGetNumber(Last) || Last != FMath::FloorToDouble(Last) || !Numbers.Contains(int32(Last)))) return false;
    FString NewScene, Hold, Phase; S->TryGetStringField(TEXT("scene"), NewScene); S->TryGetStringField(TEXT("hold"), Hold); S->TryGetStringField(TEXT("phase"), Phase);
    const bool bRecovery = !bSnapshotSeen || bDisconnected;
    if (!Director->ApplyPlatformProjection(int32(Round) + 1, Numbers, int32(Last), Hold == TEXT("pause") || Phase == TEXT("lobby"), NewScene == TEXT("end"))) return false;
    // Restore only durable programme camera. A stale/queued command is never used as a restore event.
    const TSharedPtr<FJsonObject>* Programme = nullptr; FString Camera;
    if (bRecovery && S->TryGetObjectField(TEXT("programme"), Programme) && (*Programme)->TryGetStringField(TEXT("camera"), Camera))
    {
        const FName Key = AuthoredName(CameraNames(Director->Cameras), Camera);
        if (!Key.IsNone() && Director->ActiveCamera != Key) Director->SwitchCamera(Key, 0.f);
    }
    const TSharedPtr<FJsonObject>* Preview = nullptr;
    if (S->TryGetObjectField(TEXT("preview"), Preview)) (*Preview)->TryGetStringField(TEXT("camera"), PreparedCamera);
    if (bRecovery && Director->Mode == EMiloShowMode::Live) Director->PlayMiloAction(TEXT("Idle"),true);
    if (NewScene != Scene || bRecovery) ApplyScene(NewScene, bRecovery);
    if (NewScene != Scene || bRecovery)
    {
        const TSharedPtr<FJsonObject>* Pattern = nullptr; FString Title;
        if (S->TryGetObjectField(TEXT("pattern"),Pattern) && (*Pattern)->TryGetStringField(TEXT("title"),Title)) Director->SetCaption(FString::Printf(TEXT("Ronde %d · %s"),int32(Round)+1,*Title.Left(100)));
        const TSharedPtr<FJsonObject>* Result = nullptr; const TSharedPtr<FJsonObject>* Winner = nullptr; bool bPresenting = false;
        if (S->TryGetObjectField(TEXT("result"),Result) && (*Result)->TryGetBoolField(TEXT("presenting"),bPresenting) && bPresenting && (*Result)->TryGetObjectField(TEXT("winner"),Winner)) { FString Name; if ((*Winner)->TryGetStringField(TEXT("name"),Name)) Director->SetCaption(TEXT("BINGO! Gefeliciteerd ") + Name.Left(100)); }
    }
    // These are durable native settings; applying them restores state without replaying momentary effects.
    const TSharedPtr<FJsonObject>* Settings = nullptr;
    if (S->TryGetObjectField(TEXT("studio"), Settings))
    {
        FString Door;
        if (bRecovery && Grand.IsValid() && (*Settings)->TryGetStringField(TEXT("door"),Door) && (Door == TEXT("open") || Door == TEXT("closed"))) Grand->RestorePlatformDoor(Door == TEXT("open"));
        const TSharedPtr<FJsonObject>* Light = nullptr;
        if (Rig.IsValid() && (*Settings)->TryGetObjectField(TEXT("light"), Light))
        {
            FString Mode, Preset; double Level = 1;
            if ((*Light)->TryGetStringField(TEXT("mode"),Mode)) Rig->SetAuto(Mode == TEXT("auto"));
            if ((*Light)->TryGetNumberField(TEXT("intensity"),Level) && FMath::IsFinite(Level)) Rig->MasterLevel = float(FMath::Clamp(Level,0.,1.));
            if ((*Light)->TryGetStringField(TEXT("preset"),Preset)) { const FName Key = AuthoredName(LightCues,Preset); if (!Key.IsNone()) Rig->SetCue(Key); }
        }
        const TSharedPtr<FJsonObject>* Actors = nullptr; const TSharedPtr<FJsonObject>* Milo = nullptr;
        if ((*Settings)->TryGetObjectField(TEXT("actors"),Actors) && (*Actors)->TryGetObjectField(TEXT("milo"),Milo))
        {
            FString Text, Expression;
            if ((*Milo)->TryGetStringField(TEXT("caption"),Text)) Director->SetCaption(Text.Left(500));
            if ((*Milo)->TryGetStringField(TEXT("expression"),Expression)) { const FName Morph = AuthoredName(Director->GetAvailableMiloMorphTargets(),Expression); if (!Morph.IsNone() && !Expression.Contains(TEXT("Viseme")) && !Expression.Contains(TEXT("Jaw"))) Director->SetMiloMorphWeight(Morph,1.f); }
        }
        const TSharedPtr<FJsonObject>* Decor = nullptr;
        if ((*Settings)->TryGetObjectField(TEXT("decor"),Decor))
        {
            bool Visible;
            if ((*Decor)->TryGetBoolField(TEXT("desk"),Visible)) Director->SetDeskVisible(Visible);
            if (Director->HatActor && (*Decor)->TryGetBoolField(TEXT("hat"),Visible)) Director->HatActor->SetActorHiddenInGame(!Visible);
            if (Director->WandActor && (*Decor)->TryGetBoolField(TEXT("wand"),Visible)) Director->WandActor->SetActorHiddenInGame(!Visible);
        }
    }
    const TSharedPtr<FJsonObject>* Audio = nullptr; bool bSpeaking = false; double Mouth = 0;
    if (S->TryGetObjectField(TEXT("audio"), Audio)) { (*Audio)->TryGetBoolField(TEXT("speaking"), bSpeaking); (*Audio)->TryGetNumberField(TEXT("mouth"), Mouth); }
    if (bSpeaking && Hold.IsEmpty() && FMath::IsFinite(Mouth)) Director->SetMiloJawOpen(float(FMath::Clamp(Mouth, 0., 1.))); else Director->NeutralMiloMouth();
    FString CanonicalCommit;
    S->TryGetStringField(TEXT("commitId"),CanonicalCommit);
    if (!bRecovery && !CanonicalCommit.IsEmpty() && CanonicalCommit != LastSeenCommit &&
        Hold.IsEmpty() && Last >= 1 && Last <= 75 && Numbers.Contains(int32(Last)))
        Director->PlatformReveal(int32(Last));
    // Baseline also advances on initial load/reconnect/hold: missed one-shot reveal effects are not replayed.
    LastSeenCommit = CanonicalCommit;
    Scene = NewScene; Epoch = NewEpoch; GameVersion = NewGame; StudioVersion = NewStudio; LastGoodPacket = FPlatformTime::Seconds(); bSnapshotSeen = true; bDisconnected = false;
    const TArray<TSharedPtr<FJsonValue>>* Commands = nullptr;
    if (Packet->TryGetArrayField(TEXT("commands"), Commands)) { if (Commands->Num() > 64) return false; for (const auto& C : *Commands) if (C.IsValid() && C->Type == EJson::Object) ApplyCommand(C->AsObject(), ServerTime); }
    return true;
}

void UMiloPlatformStudioSubsystem::ApplyScene(const FString& NewScene, bool bRecovery)
{
    if (Rig.IsValid() && Rig->bAutoCues) Rig->SetCue(SceneLight(NewScene));
    if (!bRecovery && NewScene == TEXT("spin")) Director->PlatformSpin();
    // No ApplyCue: its standalone script resets rounds and has independent winner/voice semantics.
    if (NewScene == TEXT("pause") || NewScene == TEXT("call") || NewScene == TEXT("end")) Director->NeutralMiloMouth();
}
void UMiloPlatformStudioSubsystem::DisconnectPresentation()
{
    if (bDisconnected) return; bDisconnected = true;
    if (Director.IsValid()) Director->PlatformDisconnect();
    if (Grand.IsValid()) Grand->StopGuestMovement();
    // Retain camera, official board and round. Reconnection applies a snapshot, never old reveals/audio.
}

void UMiloPlatformStudioSubsystem::ApplyCommand(const TSharedPtr<FJsonObject>& C, double ServerTime, bool bAccepted)
{
    FString Id, Type, Show; double Gen = 0, Expires = 0, CmdGame = 0, CmdStudio = 0, CommandSequence = 0;
    const TSharedPtr<FJsonObject>* P = nullptr; const TSharedPtr<FJsonObject>* V = nullptr;
    if (!C->TryGetStringField(TEXT("id"), Id) || !IsUuid(Id) || !C->TryGetStringField(TEXT("type"), Type) || !C->TryGetStringField(TEXT("gameId"), Show) || Show != GameId ||
        !C->TryGetNumberField(TEXT("generation"), Gen) || Gen != Generation || !C->TryGetNumberField(TEXT("sequence"), CommandSequence) || CommandSequence < 1 || CommandSequence != FMath::FloorToDouble(CommandSequence) || !C->TryGetNumberField(TEXT("expiresAt"), Expires) || Expires <= ServerTime ||
        !C->TryGetObjectField(TEXT("version"), V) || !ReadVersion(*V, CmdGame, CmdStudio) || CmdGame > GameVersion || CmdStudio > StudioVersion || !C->TryGetObjectField(TEXT("payload"), P)) return;
    if (!bAccepted) if (const auto* Cached = Receipts.Find(Id)) { QueueAck(*Cached); return; }
    if (!bAccepted && CommandSequence <= LastCommandSequence) return;
    if (!bAccepted && Receipts.Num() >= 512) { UE_LOG(LogMiloPlatform, Warning, TEXT("Native command receipt journal full; start a fresh explicit studio pairing.")); return; }
    const auto Payload = *P; auto D = Director.Get(); auto G = Grand.Get(); auto L = Rig.Get(); bool bOk = false; bool bMoving = false; FString Target, Error = TEXT("Function unavailable or request not applied by the native actor.");
    // Persist BEFORE any momentary action: a lost ACK/process crash must not execute it twice.
    if (!bAccepted)
    {
        LastCommandSequence = CommandSequence;
        if (QueueAck({Id, TEXT("accepted"), TEXT(""), GameVersion, StudioVersion})) DeferredCommands.Add(Id,C);
        return;
    }
    auto Name = [&Payload](const TCHAR* Key, const TArray<FName>& Allowed){FString S; return Payload->TryGetStringField(Key,S) ? AuthoredName(Allowed,S) : NAME_None;};
    if (Type == TEXT("camera.prepare")) { const FName Key = Name(TEXT("camera"), CameraNames(D->Cameras)); bOk = !Key.IsNone(); if (bOk) PreparedCamera = Key.ToString(); }
    else if (Type == TEXT("camera.take"))
    {
        const FName Key = Name(TEXT("camera"), CameraNames(D->Cameras)); FString Transition; double Duration = -1;
        if (!Key.IsNone() && Payload->TryGetStringField(TEXT("transition"), Transition) && (Transition == TEXT("cut") || Transition == TEXT("blend")) && Payload->TryGetNumberField(TEXT("durationMs"), Duration) && Duration >= 0 && Duration <= 5000)
        {
            bOk = D->SwitchCamera(Key, Transition == TEXT("cut") ? 0.f : float(Duration / 1000)); bMoving = bOk; Target = Key.ToString();
            if (bMoving) Motions.Add({Id, Type, Target, FPlatformTime::Seconds(), FPlatformTime::Seconds() + (Transition == TEXT("cut") ? 0 : Duration / 1000), FPlatformTime::Seconds() + Duration / 1000 + 3});
        }
    }
    else if (Type == TEXT("camera.move") && G) { const FName Key = Name(TEXT("move"), CameraNames(G->CameraActors)); bOk = !Key.IsNone() && G->PlayCameraMove(Key); bMoving = bOk; if (bMoving) Motions.Add({Id, Type, Key.ToString(), FPlatformTime::Seconds(), FPlatformTime::Seconds() + .1, FPlatformTime::Seconds() + 32}); }
    else if (Type == TEXT("camera.reset")) bOk = D->SwitchCamera(AuthoredName(CameraNames(D->Cameras), TEXT("Wide")), 0.f);
    else if (Type == TEXT("light.preset") && L) { const FName Key = Name(TEXT("preset"), LightCues); if (!Key.IsNone() && L->BoundSpotCount > 0) { L->SetCue(Key); bOk = L->ActiveCue == Key; } }
    else if (Type == TEXT("light.intensity") && L) { double Level = -1; if (Payload->TryGetNumberField(TEXT("value"), Level) && FMath::IsFinite(Level) && Level >= 0 && Level <= 1 && L->BoundSpotCount > 0) { L->MasterLevel = float(Level); bOk = true; } }
    else if (Type == TEXT("light.pulse") && L && L->BoundSpotCount > 0) { L->Pulse(); bOk = true; }
    else if (Type == TEXT("light.mode") && L) { FString Mode; if (Payload->TryGetStringField(TEXT("mode"),Mode) && (Mode == TEXT("auto") || Mode == TEXT("manual"))) { L->SetAuto(Mode == TEXT("auto")); if (L->bAutoCues) L->SetCue(SceneLight(Scene)); bOk = true; } }
    else if (Type == TEXT("effect.play") && L && L->BoundSpotCount > 0) { FString Effect; if (Payload->TryGetStringField(TEXT("effect"), Effect) && Effect == TEXT("light-pulse")) { L->Pulse(); bOk = true; } }
    else if (Type == TEXT("guest.door") && G)
    {
        FString State; if (Payload->TryGetStringField(TEXT("state"),State) && (State == TEXT("open") || State == TEXT("closed"))) { bOk = State == TEXT("open") ? G->OpenGuestDoor() : G->CloseGuestDoor(); bMoving = bOk && G->bDoorMoving; Target = State; if (bMoving) Motions.Add({Id, Type, Target, FPlatformTime::Seconds(), FPlatformTime::Seconds(), FPlatformTime::Seconds() + 12}); }
        if (G->bDoorBlocked) Error = TEXT("The guest door is blocked; clear its safe swing area.");
    }
    else if (Type == TEXT("decor.visibility"))
    {
        FString Item; bool Visible = false; if (Payload->TryGetStringField(TEXT("target"),Item) && Payload->TryGetBoolField(TEXT("visible"),Visible))
        { if (Item == TEXT("desk") && D->DeskActor) { D->SetDeskVisible(Visible); bOk = D->bDeskVisible == Visible; } else if (Item == TEXT("hat") && D->HatActor) { D->HatActor->SetActorHiddenInGame(!Visible); bOk = true; } else if (Item == TEXT("wand") && D->WandActor) { D->WandActor->SetActorHiddenInGame(!Visible); bOk = true; } }
    }
    else if (Type == TEXT("scene.cue")) { FString Cue; if (Payload->TryGetStringField(TEXT("cue"),Cue) && !AuthoredName(SceneCues,Cue).IsNone()) { ApplyScene(Cue,false); bOk = true; } }
    else if (Type.StartsWith(TEXT("actor.")))
    {
        FString Actor; Payload->TryGetStringField(TEXT("actor"),Actor);
        if (Actor == TEXT("milo") && D->MiloActor)
        {
            if (Type == TEXT("actor.action")) { const FName Key = Name(TEXT("action"),D->GetAvailableMiloActions()); bOk = !Key.IsNone() && D->PlayMiloActionAuto(Key); }
            else if (Type == TEXT("actor.stop")) { D->StopMiloMovement(false); D->NeutralMiloMouth(); bOk = D->PlayMiloAction(TEXT("Idle"),true); }
            else if (Type == TEXT("actor.caption")) { FString Text; if (Payload->TryGetStringField(TEXT("text"),Text) && Text.Len() <= 500) { D->SetCaption(Text); bOk = D->Caption == Text; } }
            else if (Type == TEXT("actor.expression")) { const FName Key = Name(TEXT("expression"),D->GetAvailableMiloMorphTargets()); bOk = !Key.IsNone() && !Key.ToString().Contains(TEXT("Viseme")) && !Key.ToString().Contains(TEXT("Jaw")) && D->SetMiloMorphWeight(Key,1.f); }
            else if (Type == TEXT("actor.look")) { FString Look; if (Payload->TryGetStringField(TEXT("target"),Look)) { if (Look == TEXT("camera") || Look == TEXT("audience")) bOk = D->SetMiloGaze(0,0); else if (Look == TEXT("machine")) bOk = D->SetMiloGaze(-.6f,0); else if (Look == TEXT("desk")) bOk = D->SetMiloGaze(0,-.5f); else if (Look == TEXT("guest") && G && G->GuestActor) bOk = D->SetMiloGaze(.6f,0); } }
        }
        else if (Actor == TEXT("guest") && G && IsValid(G->GuestActor.Get()))
        {
            if (Type == TEXT("actor.stop")) { G->StopGuestMovement(); bOk = !G->bGuestMoving; }
            else if (Type == TEXT("actor.action")) { FString Action; if (Payload->TryGetStringField(TEXT("action"),Action)) { bOk = Action == TEXT("GuestEntrance") ? G->PlayGuestEntrance() : Action == TEXT("GuestExit") ? G->PlayGuestExit() : false; bMoving = bOk && G->bGuestMoving; if (bMoving) Motions.Add({Id, Type, Action, FPlatformTime::Seconds(), FPlatformTime::Seconds(), FPlatformTime::Seconds() + 40}); } }
        }
    }
    // source.take is deliberately absent. A native ACK never proves OBS/WHIP output.
    if (!bMoving) QueueAck({Id, bOk ? TEXT("applied") : TEXT("failed"), bOk ? TEXT("") : Error, GameVersion, StudioVersion});
}

void UMiloPlatformStudioSubsystem::CheckMotions()
{
    const double Now = FPlatformTime::Seconds();
    for (int32 I = Motions.Num() - 1; I >= 0; --I)
    {
        const auto M = Motions[I]; bool Done = false, Failed = false;
        if (M.Type == TEXT("camera.take")) { const auto* Cam = Director->Cameras.Find(FName(*M.Target)); const auto PC = UGameplayStatics::GetPlayerController(this,0); Done = Now >= M.CompleteAfter && Cam && PC && PC->GetViewTarget() == Cam->Get(); }
        else if (M.Type == TEXT("camera.move")) Done = Grand.IsValid() && Now >= M.CompleteAfter && !Grand->IsCameraMoveActive() && Grand->ActiveGrandCamera.ToString() == M.Target;
        else if (M.Type == TEXT("guest.door")) { Failed = !Grand.IsValid() || Grand->bDoorBlocked; Done = Grand.IsValid() && !Grand->bDoorMoving && Grand->bDoorOpen == (M.Target == TEXT("open")); }
        else if (M.Type == TEXT("actor.action")) Done = Grand.IsValid() && !Grand->bGuestMoving;
        if (Done || Failed || Now > M.Deadline) { QueueAck({M.Id, Done && !Failed ? TEXT("applied") : TEXT("failed"), Done && !Failed ? TEXT("") : TEXT("Native transition did not finish safely; inspect the studio before retrying."), GameVersion, StudioVersion}); Motions.RemoveAt(I); }
    }
}
bool UMiloPlatformStudioSubsystem::QueueAck(const FAck& Ack)
{
    if (!Receipts.Contains(Ack.Id)) ReceiptOrder.Add(Ack.Id);
    Receipts.Add(Ack.Id,Ack); PendingAcks.RemoveAll([&Ack](const FAck& A){return A.Id == Ack.Id;}); PendingAcks.Add(Ack);
    if (!SaveJournal()) { bReady = false; DisconnectPresentation(); return false; }
    return true;
}
bool UMiloPlatformStudioSubsystem::SaveJournal() const
{
    const auto Data = MakeShared<FJsonObject>(); TArray<TSharedPtr<FJsonValue>> Values;
    for (const auto& Id : ReceiptOrder) if (const auto* A = Receipts.Find(Id)) { const auto V = MakeShared<FJsonObject>(); V->SetStringField(TEXT("id"),A->Id); V->SetStringField(TEXT("status"),A->Status); V->SetNumberField(TEXT("game"),A->Game); V->SetNumberField(TEXT("studio"),A->Studio); Values.Add(MakeShared<FJsonValueObject>(V)); }
    Data->SetNumberField(TEXT("lastCommandSequence"), LastCommandSequence);
    Data->SetArrayField(TEXT("receipts"),Values); FString Json; FJsonSerializer::Serialize(Data,TJsonWriterFactory<>::Create(&Json));
    if (!FFileHelper::SaveStringToFile(Json,*(JournalPath + TEXT(".tmp"))) || !IFileManager::Get().Move(*JournalPath,*(JournalPath + TEXT(".tmp")),true,true)) { UE_LOG(LogMiloPlatform, Error, TEXT("Cannot persist native command receipts; stop the bridge and repair Saved directory permissions.")); return false; }
    return true;
}
bool UMiloPlatformStudioSubsystem::LoadJournal()
{
    if (!IFileManager::Get().FileExists(*JournalPath)) return true;
    FString Json; TSharedPtr<FJsonObject> Data; const TArray<TSharedPtr<FJsonValue>>* Values = nullptr;
    if (!FFileHelper::LoadFileToString(Json,*JournalPath) || !ReadJson(Json,Data) || !Data->TryGetArrayField(TEXT("receipts"),Values) || Values->Num() > 512) { return false; }
    if (!Data->TryGetNumberField(TEXT("lastCommandSequence"), LastCommandSequence) || LastCommandSequence < 0 || LastCommandSequence != FMath::FloorToDouble(LastCommandSequence)) return false;
    for (const auto& Entry : *Values)
    {
        if (!Entry.IsValid() || Entry->Type != EJson::Object) continue; const auto V = Entry->AsObject(); FAck A;
        if (!V->TryGetStringField(TEXT("id"),A.Id) || !IsUuid(A.Id) || !V->TryGetStringField(TEXT("status"),A.Status) || !V->TryGetNumberField(TEXT("game"),A.Game) || !V->TryGetNumberField(TEXT("studio"),A.Studio)) continue;
        const bool bUnconfirmed = A.Status == TEXT("accepted");
        if (bUnconfirmed) { A.Status = TEXT("failed"); A.Error = TEXT("Renderer restarted before application was confirmed; the cue was not replayed."); }
        if (A.Status != TEXT("applied") && A.Status != TEXT("failed")) return false;
        Receipts.Add(A.Id,A); ReceiptOrder.AddUnique(A.Id);
        if (bUnconfirmed) PendingAcks.Add(A);
    }
    return true;
}


void UMiloPlatformStudioSubsystem::UpdateLocalPreview()
{
    // Optional extra render pass: remains opt-in until GPU load and a secured monitor transport are rehearsed.
    if (!FParse::Param(FCommandLine::Get(),TEXT("MiloPlatformPreview")) || !Director.IsValid() || PreparedCamera.IsEmpty()) return;
    const FName Key = AuthoredName(CameraNames(Director->Cameras),PreparedCamera);
    const auto* Camera = Director->Cameras.Find(Key);
    if (!Camera || !IsValid(Camera->Get())) return;
    if (!PreviewTarget)
    {
        PreviewTarget = NewObject<UTextureRenderTarget2D>(this,NAME_None,RF_Transient);
        PreviewTarget->bHDR = false;
        PreviewTarget->InitAutoFormat(640,360);
        PreviewCapture = NewObject<USceneCaptureComponent2D>(Director.Get(),NAME_None,RF_Transient);
        Director->AddInstanceComponent(PreviewCapture);
        PreviewCapture->TextureTarget = PreviewTarget;
        PreviewCapture->CaptureSource = ESceneCaptureSource::SCS_FinalColorLDR;
        PreviewCapture->bCaptureEveryFrame = true;
        PreviewCapture->RegisterComponent();
    }
    const auto Lens = Camera->Get()->GetCineCameraComponent();
    PreviewCapture->SetWorldLocationAndRotation(Camera->Get()->GetActorLocation(),Camera->Get()->GetActorRotation());
    if (Lens) { PreviewCapture->FOVAngle = Lens->FieldOfView; PreviewCapture->PostProcessSettings = Lens->PostProcessSettings; PreviewCapture->PostProcessBlendWeight = Lens->PostProcessBlendWeight; }
    // Does not move the authored camera actor or call SetViewTargetWithBlend. No programme/audio lease is claimed.
}
