#include "MiloStudioLightRig.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

#include "Components/InputComponent.h"
#include "Components/SpotLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/SpotLight.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

namespace
{
    const FName LiveSpotTag(TEXT("MiloLiveSpot"));
    const FName LegacySpotTag(TEXT("MiloShowSpot"));
    const FName PriorityAccentTag(TEXT("MiloLightAccent"));
    const FName LiveEmitterTag(TEXT("MiloLiveEmitter"));
    const FName WarmIdle(TEXT("WarmIdle"));
    const FName Opening(TEXT("Opening"));
    const FName Draw(TEXT("Draw"));
    const FName Guest(TEXT("Guest"));
    const FName Bingo(TEXT("Bingo"));
    const FName Finale(TEXT("Finale"));
    const FName CueOrder[] = {WarmIdle, Opening, Draw, Guest, Bingo, Finale};

    const FLinearColor Gold(1.0f, .60f, .23f, 1.0f);
    const FLinearColor Amber(1.0f, .77f, .45f, 1.0f);
    const FLinearColor Pink(1.0f, .30f, .67f, 1.0f);
    const FLinearColor Violet(.50f, .27f, 1.0f, 1.0f);
    const FLinearColor Cyan(.23f, .85f, 1.0f, 1.0f);
    const FLinearColor Royal(.25f, .44f, 1.0f, 1.0f);
    const FLinearColor Mint(.35f, 1.0f, .65f, 1.0f);

    struct FCueLook
    {
        FLinearColor Color = FLinearColor::White;
        // 0 = imported idle brightness; 1 = supplied peak, bounded.
        float Boost = 0.0f;
        float Sweep = 0.0f;
        float EmitterGain = 1.0f;
    };

    bool IsZone(FName Group, const TCHAR* A, const TCHAR* B = nullptr,
                const TCHAR* C = nullptr, const TCHAR* D = nullptr)
    {
        return Group == FName(A) || (B && Group == FName(B)) ||
            (C && Group == FName(C)) || (D && Group == FName(D));
    }

    float SafeFloat(float V, float Default)
    {
        return FMath::IsFinite(V) ? V : Default;
    }

    float Smooth(float U)
    {
        U = FMath::Clamp(U, 0.0f, 1.0f);
        return U * U * (3.0f - 2.0f * U);
    }

    // Continuous hue changes over several seconds (no random flickering,
    // rapid colour hashing, full blackouts, strobe or per-frame key changes).
    FLinearColor PaletteAt(FName Cue, int32 Index, float Phase, float Time)
    {
        const FLinearColor POpening[] = {Gold, Cyan, Violet, Amber};
        const FLinearColor PFinale[] = {Gold, Cyan, Pink, Mint, Violet, Amber};
        const FLinearColor PBingo[] = {Gold, Mint, Cyan, Amber};
        const FLinearColor* Palette = Cue == Finale ? PFinale : Cue == Bingo ? PBingo : POpening;
        const int32 Count = Cue == Finale ? UE_ARRAY_COUNT(PFinale) :
            Cue == Bingo ? UE_ARRAY_COUNT(PBingo) : UE_ARRAY_COUNT(POpening);
        const float Step = Cue == Finale ? 5.0f : 6.0f;
        const int32 SafeIndex = FMath::Max(0, Index) % Count;
        const float P = (Time + Phase) / Step + float(SafeIndex);
        const int32 Whole = FMath::FloorToInt(P);
        const int32 Start = (Whole % Count + Count) % Count;
        return FMath::Lerp(Palette[Start], Palette[(Start + 1) % Count], Smooth(FMath::Frac(P)));
    }

    FCueLook LookFor(FName Cue, FName Group, int32 Index, float Phase, float Time)
    {
        FCueLook L;
        const bool Stage = IsZone(Group, TEXT("Stage"), TEXT("Center"), TEXT("Desk"));
        const bool Machine = IsZone(Group, TEXT("Machine"), TEXT("Board"), TEXT("Draw"));
        const bool Entrance = IsZone(Group, TEXT("Guest"), TEXT("Tunnel"), TEXT("Portal"), TEXT("Entrance")) || Group == FName(TEXT("Crown"));
        const bool Arch = IsZone(Group, TEXT("Arches"), TEXT("Crown"), TEXT("Banner"), TEXT("Back"));
        const bool Stars = IsZone(Group, TEXT("Stars"), TEXT("Ceiling"), TEXT("Roof"), TEXT("Chandelier"));
        const bool Audience = IsZone(Group, TEXT("Audience"), TEXT("Tribune"));
        const bool Floor = IsZone(Group, TEXT("Floor"), TEXT("Podium"));

        if (Cue == WarmIdle)
            return L;

        if (Cue == Opening)
        {
            L.Color = (Stage || Arch) ? Amber : PaletteAt(Cue, Index, Phase, Time);
            L.Boost = Stage || Arch ? .68f : (Audience ? .33f : .50f);
            L.Sweep = Arch ? .20f : (Audience ? .16f : .72f);
            L.EmitterGain = Stars || Arch ? 1.36f : 1.22f;
        }
        else if (Cue == Draw)
        {
            L.Color = Machine ? Gold : Stage ? Amber : (Stars ? Cyan : Violet);
            L.Boost = Machine ? .88f : (Stage ? .38f : .17f);
            L.Sweep = Machine ? .45f : .12f;
            L.EmitterGain = Machine ? 1.58f : (Stage ? 1.16f : 1.02f);
        }
        else if (Cue == Guest)
        {
            L.Color = Entrance ? Gold : (Audience ? Pink : Stage ? Amber : Violet);
            L.Boost = Entrance ? .88f : (Audience ? .44f : .28f);
            L.Sweep = Entrance ? .68f : .16f;
            L.EmitterGain = Entrance ? 1.55f : (Floor || Arch ? 1.18f : 1.05f);
        }
        else if (Cue == Bingo)
        {
            L.Color = Machine || Stage ? Gold : PaletteAt(Cue, Index, Phase, Time);
            L.Boost = Stage || Machine ? .93f : .70f;
            L.Sweep = Stage ? .50f : .65f;
            L.EmitterGain = Stage || Machine || Stars ? 1.60f : 1.36f;
        }
        else if (Cue == Finale)
        {
            L.Color = Stage ? FMath::Lerp(Amber, PaletteAt(Cue, Index, Phase, Time), .35f)
                            : PaletteAt(Cue, Index, Phase, Time);
            L.Boost = Stage ? .78f : .88f;
            L.Sweep = Stage ? .40f : .90f;
            L.EmitterGain = Stars || Arch || Floor ? 1.60f : 1.38f;
        }
        return L;
    }

    bool HasParameters(UMaterialInterface* Mat, FName ColorName, FName LevelName)
    {
        if (!IsValid(Mat)) return false;
        TArray<FMaterialParameterInfo> ColorInfos, ScalarInfos;
        TArray<FGuid> ColorIds, ScalarIds;
        Mat->GetAllVectorParameterInfo(ColorInfos, ColorIds);
        Mat->GetAllScalarParameterInfo(ScalarInfos, ScalarIds);
        const bool bColor = ColorInfos.ContainsByPredicate(
            [ColorName](const FMaterialParameterInfo& X) { return X.Name == ColorName; });
        const bool bLevel = ScalarInfos.ContainsByPredicate(
            [LevelName](const FMaterialParameterInfo& X) { return X.Name == LevelName; });
        return bColor && bLevel;
    }

    // UE angles are half-cone degrees. Use the wider value first when
    // opening the iris and the smaller inner value first when narrowing it.
    void ApplyCone(USpotLightComponent* C, float Inner, float Outer)
    {
        if (Outer < C->OuterConeAngle)
        {
            if (FMath::Abs(Inner - C->InnerConeAngle) > .12f) C->SetInnerConeAngle(Inner);
            if (FMath::Abs(Outer - C->OuterConeAngle) > .12f) C->SetOuterConeAngle(Outer);
        }
        else
        {
            if (FMath::Abs(Outer - C->OuterConeAngle) > .12f) C->SetOuterConeAngle(Outer);
            if (FMath::Abs(Inner - C->InnerConeAngle) > .12f) C->SetInnerConeAngle(Inner);
        }
    }

    float BlendFactor(float Dt, float Rate)
    {
        return FMath::Clamp(1.0f - FMath::Exp(-Rate * Dt), 0.0f, 1.0f);
    }
}

AMiloStudioLightRig::AMiloStudioLightRig()
{
    PrimaryActorTick.bCanEverTick = true;
    PrimaryActorTick.TickInterval = 1.0f / 30.0f;
    bReplicates = false;
}

void AMiloStudioLightRig::BeginPlay()
{
    Super::BeginPlay();
    int32 RequestedActiveFixtures = MaxActiveSpots;
    if (FParse::Value(FCommandLine::Get(), TEXT("MiloMaxActiveSpots="), RequestedActiveFixtures))
        MaxActiveSpots = FMath::Clamp(RequestedActiveFixtures, 0, 64);
    BindFixtures();
    SetCue(InitialCue);
    BindShowDirector();
    BindKeyboard();
    // Apply authored idle/cue baseline immediately, before the first render tick.
    ApplyLighting(.04f);
    UE_LOG(LogTemp, Log, TEXT("Milo V18 light rig: %d spots, %d emitter slots, cue %s"),
           BoundSpotCount, BoundEmitterCount, *ActiveCue.ToString());
}

void AMiloStudioLightRig::BindFixtures()
{
    // Called once; no tick-time re-capture which would drift imported idle values.
    if (BoundSpots.Num() || BoundEmitters.Num()) return;
    TSet<ASpotLight*> SeenSpots;
    TSet<AStaticMeshActor*> SeenHeads;
    const FTransform RigTransform = GetActorTransform();
    const int32 Limit = FMath::Clamp(MaxControlledSpots, 1, 64);

    int32 ExtraSpots = 0;
    for (int32 I = 0; I < SpotActors.Num(); ++I)
    {
        ASpotLight* Spot = SpotActors[I].Get();
        if (!IsValid(Spot) || SeenSpots.Contains(Spot) ||
            !Spot->ActorHasTag(LiveSpotTag) || Spot->ActorHasTag(LegacySpotTag))
            continue;
        USpotLightComponent* C = Spot->SpotLightComponent.Get();
        if (!IsValid(C)) continue;
        SeenSpots.Add(Spot);
        if (BoundSpots.Num() >= Limit)
        {
            // No mutation of unbound fixtures, even for malformed metadata.
            ++ExtraSpots;
            continue;
        }
        FBoundSpot& S = BoundSpots.AddDefaulted_GetRef();
        S.Actor = Spot;
        S.Component = C;
        S.RestRotation = Spot->GetActorQuat();
        S.RestIntensity = FMath::Max(0.0f, SafeFloat(C->Intensity, 0.0f));
        // Original colours/brightness are captured exactly once (UE FColor -> linear).
        S.RestColor = C->GetLightColor();
        S.CurrentColor = S.RestColor;
        S.CurrentIntensity = S.RestIntensity;
        S.RestInnerCone = S.CurrentInnerCone = C->InnerConeAngle;
        S.RestOuterCone = S.CurrentOuterCone = C->OuterConeAngle;
        S.bOriginallyCastShadow = C->CastShadows;
        S.bPriorityAccent = Spot->ActorHasTag(PriorityAccentTag);
        S.bOriginallyUseTemperature = C->bUseTemperature;
        const float RequestedPeak = SpotPeakLumens.IsValidIndex(I)
            ? SafeFloat(SpotPeakLumens[I], S.RestIntensity * 2.2f)
            : S.RestIntensity * 2.2f;
        S.PeakIntensity = FMath::Clamp(RequestedPeak, S.RestIntensity,
            FMath::Max(S.RestIntensity, 25000.0f));
        S.Group = SpotGroups.IsValidIndex(I) ? SpotGroups[I] : FName(TEXT("Stage"));
        S.PaletteIndex = SpotPaletteIndices.IsValidIndex(I) ? SpotPaletteIndices[I] : I;
        S.PhaseOffset = float(I % 17) * .47f;

        const FVector DefaultTarget = RigTransform.InverseTransformPosition(
            Spot->GetActorLocation() + Spot->GetActorForwardVector() * 1200.0);
        S.IdleTargetLocal = SpotTargetsLocal.IsValidIndex(I)
            ? SpotTargetsLocal[I] : DefaultTarget;
        if (S.IdleTargetLocal.ContainsNaN()) S.IdleTargetLocal = DefaultTarget;
        S.PerformanceTargetLocal = SpotPerformanceTargetsLocal.IsValidIndex(I)
            ? SpotPerformanceTargetsLocal[I] : S.IdleTargetLocal;
        if (S.PerformanceTargetLocal.ContainsNaN()) S.PerformanceTargetLocal = S.IdleTargetLocal;

        AStaticMeshActor* Head = SpotHeadActors.IsValidIndex(I) ? SpotHeadActors[I].Get() : nullptr;
        // Opt-in dedicated optical head, never a grouped master or mount. Do
        // not rotate an actor multiple times if the importer accidentally repeats a head.
        if (IsValid(Head) &&
            Head->ActorHasTag(FName(TEXT("MiloLiveHead"))) &&
            !SeenHeads.Contains(Head) &&
            FVector::Distance(Head->GetActorLocation(), Spot->GetActorLocation()) < 250.0)
        {
            SeenHeads.Add(Head);
            S.HeadActor = Head;
            S.HeadRestRotation = Head->GetActorQuat();
            S.HeadRelativeRotation = S.RestRotation.Inverse() * S.HeadRestRotation;
        }
        C->SetCastShadows(false);
        C->SetUseTemperature(false); // preserve explicit channel colours for the rig
    }

    // A unique component/slot pair gets exactly one MID and one baseline.
    TMap<UStaticMeshComponent*, TSet<int32>> SeenSlots;
    for (int32 I = 0; I < EmissiveActors.Num(); ++I)
    {
        AStaticMeshActor* Actor = EmissiveActors[I].Get();
        if (!IsValid(Actor) || !Actor->ActorHasTag(LiveEmitterTag) ||
            Actor->ActorHasTag(FName(TEXT("MiloBoard"))) ||
            Actor->ActorHasTag(FName(TEXT("MiloDeskBoard"))) ||
            !EmissiveSlots.IsValidIndex(I))
            continue;
        UStaticMeshComponent* Component = Actor->GetStaticMeshComponent();
        const int32 Slot = EmissiveSlots[I];
        if (!IsValid(Component) || Slot < 0 || Slot >= Component->GetNumMaterials()) continue;
        TSet<int32>& Slots = SeenSlots.FindOrAdd(Component);
        if (Slots.Contains(Slot)) continue;
        UMaterialInterface* PreviousMat = Component->GetMaterial(Slot);
        // No runtime parameter changes to screens, panorama, marble, golden
        // base material or logo: those are not designated lamp slots.
        if (!HasParameters(PreviousMat, EmissiveColorParameter, EmissiveIntensityParameter))
            continue;
        UMaterialInstanceDynamic* MID = Component->CreateDynamicMaterialInstance(Slot, PreviousMat);
        if (!IsValid(MID)) continue;

        Slots.Add(Slot);
        RuntimeMaterials.Add(MID);
        FBoundEmitter& E = BoundEmitters.AddDefaulted_GetRef();
        E.Component = Component;
        E.Slot = Slot;
        E.PreviousMaterial = PreviousMat;
        E.MID = MID;
        E.Group = EmissiveGroups.IsValidIndex(I) ? EmissiveGroups[I] : FName(TEXT("Arches"));
        E.PaletteIndex = EmissivePaletteIndices.IsValidIndex(I) ? EmissivePaletteIndices[I] : I;
        E.PhaseOffset = float(I % 17) * .47f;
        E.RestColor = MID->K2_GetVectorParameterValue(EmissiveColorParameter);
        E.RestLevel = FMath::Max(0.0f, SafeFloat(MID->K2_GetScalarParameterValue(EmissiveIntensityParameter), 1.0f));
        E.CurrentColor = E.RestColor;
        E.CurrentLevel = E.RestLevel;
    }
    BoundSpotCount = BoundSpots.Num();
    BoundEmitterCount = BoundEmitters.Num();
    if (ExtraSpots > 0)
        UE_LOG(LogTemp, Warning, TEXT("Milo V18: %d extra dedicated spot fixtures left unmanaged (metadata exceeds cap)"), ExtraSpots);
}

FName AMiloStudioLightRig::CanonicalCue(FName CueName)
{
    for (FName Cue : CueOrder)
        if (CueName == Cue) return Cue;
    return NAME_None;
}

void AMiloStudioLightRig::SwitchCue(FName CueName)
{
    if (ActiveCue == CueName) return;
    ActiveCue = CueName;
    TimeInCue = 0.0f;
}

void AMiloStudioLightRig::SetCue(FName CueName)
{
    CueName = CanonicalCue(CueName);
    if (CueName.IsNone()) return;
    PersistentCue = CueName;
    TemporaryRemaining = 0.0f;
    SwitchCue(CueName);
}

void AMiloStudioLightRig::TriggerCue(FName CueName, float DurationSeconds)
{
    CueName = CanonicalCue(CueName);
    if (CueName.IsNone()) return;
    TemporaryRemaining = FMath::Clamp(SafeFloat(DurationSeconds, 3.8f), 2.0f, 30.0f);
    SwitchCue(CueName);
}

void AMiloStudioLightRig::SetAuto(bool bEnabled)
{
    bAutoCues = bEnabled;
    bDirectorPaused = false;
    if (!bEnabled)
    {
        TemporaryRemaining = 0.0f;
        SwitchCue(PersistentCue);
    }
    else
    {
        BindShowDirector();
        if (IsValid(BoundDirector.Get()))
        {
            OnDirectorMode(BoundDirector->Mode);
            if (BoundDirector->Mode == EMiloShowMode::Live || BoundDirector->Mode == EMiloShowMode::Rehearsal)
                OnDirectorCue(BoundDirector->ActiveCue);
        }
    }
}

void AMiloStudioLightRig::Pulse(float DurationSeconds)
{
    // Suppress retriggers during a pulse, including held-key repeats; soft accent only.
    if (PulseRemaining > 0.0f) return;
    PulseDuration = FMath::Clamp(SafeFloat(DurationSeconds, 3.0f), 2.5f, 6.0f);
    PulseRemaining = PulseDuration;
}

void AMiloStudioLightRig::NextCue()
{
    // This is a deliberate manual override. F11 can return to show event cues.
    bAutoCues = false;
    bDirectorPaused = false;
    int32 Index = 0;
    for (int32 I = 0; I < UE_ARRAY_COUNT(CueOrder); ++I)
        if (ActiveCue == CueOrder[I]) { Index = I; break; }
    SetCue(CueOrder[(Index + 1) % UE_ARRAY_COUNT(CueOrder)]);
    UE_LOG(LogTemp, Log, TEXT("Milo V18 light cue: %s"), *ActiveCue.ToString());
}

void AMiloStudioLightRig::ToggleAuto()
{
    SetAuto(!bAutoCues);
    UE_LOG(LogTemp, Log, TEXT("Milo V18 automatic show lighting: %s"), bAutoCues ? TEXT("on") : TEXT("off"));
}

void AMiloStudioLightRig::KeyboardPulse()
{
    Pulse(3.0f);
}

void AMiloStudioLightRig::BindShowDirector()
{
    if (IsValid(BoundDirector.Get()) || !GetWorld()) return;
    for (TActorIterator<AMiloShowDirector> It(GetWorld()); It; ++It)
    {
        if (!IsValid(*It)) continue;
        BoundDirector = *It;
        BoundDirector->OnCueChanged.AddUniqueDynamic(this, &AMiloStudioLightRig::OnDirectorCue);
        BoundDirector->OnNumberDrawn.AddUniqueDynamic(this, &AMiloStudioLightRig::OnDirectorDraw);
        BoundDirector->OnModeChanged.AddUniqueDynamic(this, &AMiloStudioLightRig::OnDirectorMode);
        // If the rig is loaded after a show started, join the actual current cue.
        // Rehearsal starts with the imported warm look until a cue is triggered.
        if (bAutoCues && BoundDirector->Mode != EMiloShowMode::Rehearsal)
        {
            OnDirectorMode(BoundDirector->Mode);
            if (BoundDirector->Mode == EMiloShowMode::Live) OnDirectorCue(BoundDirector->ActiveCue);
        }
        break;
    }
}

void AMiloStudioLightRig::BindKeyboard()
{
    // The integrated renderer accepts controls only through the leased platform bridge.
    if (!FParse::Param(FCommandLine::Get(), TEXT("MiloStandaloneRehearsal")) || FParse::Param(FCommandLine::Get(), TEXT("MiloPlatformStudio"))) return;
    if (!bEnableKeyboard || IsValid(InputOwner.Get()) || !GetWorld()) return;
    APlayerController* PC = GetWorld()->GetFirstPlayerController();
    if (!IsValid(PC) || !PC->IsLocalController()) return;
    EnableInput(PC);
    if (!InputComponent) return;
    InputOwner = PC;
    InputComponent->bBlockInput = false;
    InputComponent->BindKey(EKeys::F10, IE_Pressed, this, &AMiloStudioLightRig::NextCue);
    InputComponent->BindKey(EKeys::F11, IE_Pressed, this, &AMiloStudioLightRig::ToggleAuto);
    InputComponent->BindKey(EKeys::F12, IE_Pressed, this, &AMiloStudioLightRig::KeyboardPulse);
}

void AMiloStudioLightRig::OnDirectorCue(FName Cue)
{
    if (!bAutoCues || bDirectorPaused) return;
    if (Cue == FName(TEXT("Welcome"))) SetCue(Opening);
    else if (Cue == FName(TEXT("Rules"))) SetCue(WarmIdle);
    else if (Cue == FName(TEXT("Magic"))) SetCue(Opening);
    else if (Cue == Guest || Cue == FName(TEXT("GuestEntrance"))) SetCue(Guest);
    else if (Cue == Bingo) TriggerCue(Bingo, 5.0f);
    else if (Cue == Finale) SetCue(Finale);
    else if (Cue == FName(TEXT("Goodbye"))) SetCue(WarmIdle);
    else if (Cue == FName(TEXT("Round1")) || Cue == FName(TEXT("Round2")) ||
             Cue == FName(TEXT("Round3"))) SetCue(WarmIdle);
}

void AMiloStudioLightRig::OnDirectorDraw(int32 Number, int32 Round)
{
    if (!bAutoCues || bDirectorPaused || Number <= 0 || Number > 75 || Round < 1) return;
    // The actual legacy draw event does not establish that a card has bingo.
    // A bingo cue is triggered manually / by SetCue or TriggerCue, never guessed.
    TriggerCue(Draw, 3.8f);
}

void AMiloStudioLightRig::OnDirectorMode(EMiloShowMode Mode)
{
    if (!bAutoCues) return;
    if (Mode == EMiloShowMode::Paused)
    {
        bDirectorPaused = true;
        return;
    }
    const bool bWasPaused = bDirectorPaused;
    bDirectorPaused = false;
    if (Mode == EMiloShowMode::Stopped || Mode == EMiloShowMode::Rehearsal)
    {
        SetCue(WarmIdle);
        PulseRemaining = 0.0f;
    }
    else if (Mode == EMiloShowMode::Live && !bWasPaused)
        SetCue(Opening);
}

void AMiloStudioLightRig::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);
    const float Dt = FMath::Clamp(SafeFloat(DeltaSeconds, 0.0f), 0.0f, .1f);
    BindRetryRemaining -= Dt;
    if (BindRetryRemaining <= 0.0f)
    {
        BindShowDirector();
        BindKeyboard();
        BindRetryRemaining = .75f;
    }
    if (!bDirectorPaused)
    {
        // Periodic hue mathematically remains bounded after many hours of show time.
        TimeInCue = FMath::Fmod(TimeInCue + Dt, 3600.0f);
        if (TemporaryRemaining > 0.0f)
        {
            TemporaryRemaining = FMath::Max(0.0f, TemporaryRemaining - Dt);
            if (TemporaryRemaining <= 0.0f) SwitchCue(PersistentCue);
        }
        PulseRemaining = FMath::Max(0.0f, PulseRemaining - Dt);
    }
    ApplyLighting(Dt);
}

void AMiloStudioLightRig::ApplyLighting(float Dt)
{
    const float Master = FMath::Clamp(SafeFloat(MasterLevel, 1.0f), 0.0f, 1.0f);
    const float T = BlendFactor(Dt, 2.2f);
    const float RT = BlendFactor(Dt, 1.4f);
    const int32 SpotCount = BoundSpots.Num();
    const int32 ActiveCount = FMath::Clamp(MaxActiveSpots, 0, SpotCount);
    int32 AccentCount = 0;
    for (const FBoundSpot& S : BoundSpots) if (S.bPriorityAccent) ++AccentCount;
    const int32 AccentBudget = FMath::Min(ActiveCount, AccentCount);
    const int32 MovingBudget = ActiveCount - AccentBudget;
    const int32 MovingCount = SpotCount - AccentCount;
    int32 AccentRank = 0, MovingRank = 0;
    // Even spacing within each class; architectural accents stay on first.
    auto IsActiveRank = [](int32 Rank, int32 Count, int32 Budget)
    {
        return Count > 0 && Budget > 0 &&
            ((Rank + 1) * Budget / Count != Rank * Budget / Count);
    };
    const FTransform RigTransform = GetActorTransform();
    float Accent = 0.0f;
    if (PulseRemaining > 0.0f)
    {
        // Exactly one slow sine-squared rise and fall: floor never darkens.
        const float U = FMath::Clamp(1.0f - PulseRemaining / PulseDuration, 0.0f, 1.0f);
        Accent = .18f * FMath::Square(FMath::Sin(PI * U));
    }

    for (int32 I = 0; I < SpotCount; ++I)
    {
        FBoundSpot& S = BoundSpots[I];
        const bool bWithinActiveBudget = S.bPriorityAccent
            ? IsActiveRank(AccentRank++, AccentCount, AccentBudget)
            : IsActiveRank(MovingRank++, MovingCount, MovingBudget);
        ASpotLight* Spot = S.Actor.Get();
        USpotLightComponent* C = S.Component.Get();
        if (!IsValid(Spot) || !IsValid(C)) continue;
        const FCueLook L = LookFor(ActiveCue, S.Group, S.PaletteIndex, S.PhaseOffset, TimeInCue);
        float DesiredIntensity = FMath::Lerp(S.RestIntensity, S.PeakIntensity,
            FMath::Clamp(L.Boost + Accent, 0.0f, 1.0f)) * Master;
        // Smooth performance iris only on moving-head spots, not broad
        // architectural washes. Keep total luminous flux below authored peaks.
        const float Iris = (ActiveCue == WarmIdle || S.bPriorityAccent) ? 1.0f :
            (ActiveCue == Finale ? .50f : (ActiveCue == Bingo ? .56f : .625f));
        const float OuterGoal = S.RestOuterCone * Iris;
        const float InnerGoal = S.RestInnerCone * Iris;
        S.CurrentOuterCone = FMath::Lerp(S.CurrentOuterCone, OuterGoal, RT);
        S.CurrentInnerCone = FMath::Lerp(S.CurrentInnerCone, InnerGoal, RT);
        if (FMath::Abs(S.CurrentOuterCone - OuterGoal) < .04f) S.CurrentOuterCone = OuterGoal;
        if (FMath::Abs(S.CurrentInnerCone - InnerGoal) < .04f) S.CurrentInnerCone = InnerGoal;
        if (bWithinActiveBudget)
            ApplyCone(C, S.CurrentInnerCone, S.CurrentOuterCone);
        // Narrower beams concentrate lux; temper the peak slightly.
        DesiredIntensity *= FMath::Lerp(.80f, 1.0f, Iris);
        if (!bWithinActiveBudget) DesiredIntensity = 0.0f;
        const FLinearColor DesiredColor = ActiveCue == WarmIdle ? S.RestColor :
            FMath::Lerp(S.RestColor, L.Color, .66f);

        S.CurrentIntensity = bWithinActiveBudget ? FMath::Lerp(S.CurrentIntensity, DesiredIntensity, T) : 0.0f;
        if (FMath::Abs(S.CurrentIntensity - DesiredIntensity) < .035f)
            S.CurrentIntensity = DesiredIntensity;
        S.CurrentColor = FMath::Lerp(S.CurrentColor, DesiredColor, T);
        if (S.CurrentColor.Equals(DesiredColor, .001f)) S.CurrentColor = DesiredColor;

        if (FMath::Abs(C->Intensity - S.CurrentIntensity) > 0.01f)
            C->SetIntensity(S.CurrentIntensity);
        if (!C->GetLightColor().Equals(S.CurrentColor, .002f))
            C->SetLightColor(S.CurrentColor, false); // false = explicit linear input

        FQuat DesiredRotation = S.RestRotation;
        if (ActiveCue != WarmIdle)
        {
            // Sweep ONLY between authored local idle and performance targets,
            // never beyond a supplied safe aim limit or automatically into crowd.
            // ~11 second oscillation: slower than any strobing/flash behaviour.
            const float Wave = (.5f + .5f * FMath::Sin((TimeInCue + S.PhaseOffset) * .56f));
            const FVector LocalTarget = FMath::Lerp(S.IdleTargetLocal, S.PerformanceTargetLocal,
                FMath::Clamp(L.Sweep * Wave, 0.0f, 1.0f));
            const FVector Direction = RigTransform.TransformPosition(LocalTarget) - Spot->GetActorLocation();
            if (!Direction.ContainsNaN() && !Direction.IsNearlyZero())
                DesiredRotation = Direction.Rotation().Quaternion();
        }
        const FQuat Current = Spot->GetActorQuat();
        FQuat Next = FQuat::Slerp(Current, DesiredRotation, RT).GetNormalized();
        if (Next.AngularDistance(DesiredRotation) < .0005) Next = DesiredRotation;
        if (Current.AngularDistance(Next) > .00025)
            Spot->SetActorRotation(Next);
        if (AStaticMeshActor* Head = S.HeadActor.Get())
        {
            const FQuat NewHead = (Spot->GetActorQuat() * S.HeadRelativeRotation).GetNormalized();
            if (Head->GetActorQuat().AngularDistance(NewHead) > .00025)
                Head->SetActorRotation(NewHead);
        }
    }

    for (FBoundEmitter& E : BoundEmitters)
    {
        UMaterialInstanceDynamic* MID = E.MID.Get();
        if (!IsValid(MID)) continue;
        const FCueLook L = LookFor(ActiveCue, E.Group, E.PaletteIndex, E.PhaseOffset, TimeInCue);

        // Warm/idle materials remain exactly as authored, notably soft purples
        // and gold; saturated cue tints mix in only moderately so signage stays legible.
        const FLinearColor Tint = ActiveCue == WarmIdle ? FLinearColor::White :
            FMath::Lerp(FLinearColor::White, L.Color, .42f);
        const FLinearColor TargetColor = E.RestColor * Tint;
        const float TargetLevel = E.RestLevel *
            FMath::Clamp(L.EmitterGain + Accent * .7f, 0.0f, 1.78f) * Master;
        const FLinearColor NextColor = FMath::Lerp(E.CurrentColor, TargetColor, T);
        const float NextLevel = FMath::Lerp(E.CurrentLevel, TargetLevel, T);
        if (!E.CurrentColor.Equals(NextColor, .0005f))
        {
            E.CurrentColor = NextColor.Equals(TargetColor, .002f) ? TargetColor : NextColor;
            MID->SetVectorParameterValue(EmissiveColorParameter, E.CurrentColor);
        }
        if (FMath::Abs(E.CurrentLevel - NextLevel) > .0005f)
        {
            E.CurrentLevel = FMath::Abs(NextLevel - TargetLevel) < .002f ? TargetLevel : NextLevel;
            MID->SetScalarParameterValue(EmissiveIntensityParameter, E.CurrentLevel);
        }
    }
}

void AMiloStudioLightRig::RestoreFixtureBaselines()
{
    for (const FBoundSpot& S : BoundSpots)
    {
        if (USpotLightComponent* C = S.Component.Get())
        {
            C->SetIntensity(S.RestIntensity);
            // Restore the authored iris exactly, not just to threshold.
            if (S.RestOuterCone < C->OuterConeAngle)
            {
                C->SetInnerConeAngle(S.RestInnerCone);
                C->SetOuterConeAngle(S.RestOuterCone);
            }
            else
            {
                C->SetOuterConeAngle(S.RestOuterCone);
                C->SetInnerConeAngle(S.RestInnerCone);
            }
            C->SetLightColor(S.RestColor, false);
            C->SetCastShadows(S.bOriginallyCastShadow);
            C->SetUseTemperature(S.bOriginallyUseTemperature);
        }
        if (ASpotLight* Spot = S.Actor.Get()) Spot->SetActorRotation(S.RestRotation);
        if (AStaticMeshActor* Head = S.HeadActor.Get()) Head->SetActorRotation(S.HeadRestRotation);
    }
    for (const FBoundEmitter& E : BoundEmitters)
    {
        if (UStaticMeshComponent* C = E.Component.Get())
        {
            if (C->GetMaterial(E.Slot) == E.MID.Get() && E.PreviousMaterial.IsValid())
                C->SetMaterial(E.Slot, E.PreviousMaterial.Get());
        }
    }
}

void AMiloStudioLightRig::EndPlay(const EEndPlayReason::Type Reason)
{
    if (IsValid(BoundDirector.Get()))
    {
        BoundDirector->OnCueChanged.RemoveDynamic(this, &AMiloStudioLightRig::OnDirectorCue);
        BoundDirector->OnNumberDrawn.RemoveDynamic(this, &AMiloStudioLightRig::OnDirectorDraw);
        BoundDirector->OnModeChanged.RemoveDynamic(this, &AMiloStudioLightRig::OnDirectorMode);
    }
    if (IsValid(InputOwner.Get())) DisableInput(InputOwner.Get());
    RestoreFixtureBaselines();
    RuntimeMaterials.Reset();
    BoundEmitters.Reset();
    BoundSpots.Reset();
    BoundDirector = nullptr;
    InputOwner = nullptr;
    Super::EndPlay(Reason);
}
