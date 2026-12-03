#include "MiloShowDirector.h"

#include "Animation/AnimSequence.h"
#include "Animation/MorphTarget.h"
#include "CineCameraActor.h"
#include "Components/LightComponent.h"
#include "Components/SpotLightComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/Canvas.h"
#include "Engine/CanvasRenderTarget2D.h"
#include "Engine/Engine.h"
#include "Engine/Light.h"
#include "Engine/SpotLight.h"
#include "Animation/SkeletalMeshActor.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/StaticMeshActor.h"
#include "EngineUtils.h"
#include "GameFramework/PlayerController.h"
#include "Kismet/GameplayStatics.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "CanvasItem.h"
#include "TimerManager.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

namespace
{
    const FName CameraOrder[] = {TEXT("Wide"),TEXT("Milo"),TEXT("Left"),TEXT("Right"),TEXT("Machine"),TEXT("Board")};
    // FBX imports may namespace or underscore morph targets; normalize for safe lookup.
    FString NormalizedName(FName Name)
    {
        FString Out;
        for(TCHAR Ch:Name.ToString())
            if(FChar::IsAlnum(Ch)) Out.AppendChar(FChar::ToLower(Ch));
        return Out;
    }
    // Actor tags persist across editor import and runtime. No matching of
    // display labels or manipulation of unrelated studio/user lights.
    FName LightShowFixtureId(const AActor* Actor)
    {
        if(!Actor) return NAME_None;
        static const FString Prefix=TEXT("MiloShowSpotId_");
        for(const FName& Tag:Actor->Tags)
        {
            const FString Value=Tag.ToString();
            if(Value.StartsWith(Prefix,ESearchCase::CaseSensitive))
                return FName(*Value.Mid(Prefix.Len()));
        }
        return NAME_None;
    }
    FLinearColor ShowPalette(EMiloLightShowPreset Preset,int32 Index,float Seconds,bool bMoving,const FLinearColor& Fallback)
    {
        static const FLinearColor Magic[]={{.43f,.035f,1.f,1.f},{.015f,.72f,1.f,1.f}};
        static const FLinearColor Party[]={{1.f,.018f,.40f,1.f},{.035f,.18f,1.f,1.f},{1.f,.44f,.035f,1.f}};
        static const FLinearColor Finale[]={{.95f,.08f,.12f,1.f},{1.f,.56f,.035f,1.f},{.12f,.85f,.25f,1.f},{.015f,.65f,1.f,1.f},{.50f,.045f,1.f,1.f},{1.f,.045f,.54f,1.f}};
        const FLinearColor* Palette=nullptr;
        int32 Count=0;
        switch(Preset)
        {
            case EMiloLightShowPreset::Magic: Palette=Magic;Count=UE_ARRAY_COUNT(Magic);break;
            case EMiloLightShowPreset::Party: Palette=Party;Count=UE_ARRAY_COUNT(Party);break;
            case EMiloLightShowPreset::Finale: Palette=Finale;Count=UE_ARRAY_COUNT(Finale);break;
            default:return Fallback;
        }
        // Palette crossfades last several seconds. Never toggle a light on/off,
        // never use a rapid flashing pattern; safe for a children's show.
        const float StepSeconds=Preset==EMiloLightShowPreset::Magic?8.f:6.f;
        const float Phase=static_cast<float>(FMath::Max(0,Index))+(bMoving?FMath::Max(0.f,Seconds)/StepSeconds:0.f);
        const int32 Whole=FMath::FloorToInt(Phase);
        const float T=Phase-static_cast<float>(Whole);
        const float Smooth=T*T*(3.f-2.f*T);
        const FLinearColor Hue=FMath::Lerp(Palette[Whole%Count],Palette[(Whole+1)%Count],Smooth);
        return FMath::Lerp(Hue,FLinearColor(.78f,.58f,.39f,1.f),.30f);
    }
    const FName MouthMorphs[] = {TEXT("JawOpen"),TEXT("Viseme_AA"),TEXT("Viseme_OO"),
        TEXT("Viseme_EE"),TEXT("Viseme_FV"),TEXT("Viseme_MBP")};
    const FName CueOrder[] = {TEXT("Welcome"),TEXT("Rules"),TEXT("Round1"),TEXT("Magic"),TEXT("Round2"),TEXT("Round3"),TEXT("Finale"),TEXT("Goodbye")};
    void Tile(UCanvas* Canvas, float X, float Y, float W, float H, const FLinearColor& Color)
    {
        FCanvasTileItem Item(FVector2D(X,Y), FVector2D(W,H), Color);
        Item.BlendMode=SE_BLEND_Opaque;
        Canvas->DrawItem(Item);
    }
    void BoardText(UCanvas* Canvas,const FString& Str,float X,float Y,float Size,const FLinearColor& Color)
    {
        if (!GEngine || !GEngine->GetLargeFont()) return;
        FCanvasTextItem Item(FVector2D(X,Y), FText::FromString(Str), GEngine->GetLargeFont(), Color);
        Item.Scale=FVector2D(Size,Size);
        Canvas->DrawItem(Item);
    }
    void FitText(UCanvas* Canvas,const FString& Str,float CX,float CY,float MaxW,float MaxH,const FLinearColor& Color)
    {
        if(!Canvas || !GEngine || !GEngine->GetLargeFont()) return;
        const UFont* Font=GEngine->GetLargeFont();
        float TW=0.f,TH=0.f;
        Canvas->TextSize(Font,FStringView(*Str,Str.Len()),TW,TH,1.f,1.f);
        if(TW<=0.f || TH<=0.f) return;
        const float Scale=FMath::Min(MaxW/TW,MaxH/TH);
        BoardText(Canvas,Str,CX-TW*Scale*.5f,CY-TH*Scale*.5f,Scale,Color);
    }

    // A lightweight shaded disk built with the existing opaque CanvasTileItem.
    // Drawn only when the bingo state changes; no expensive per-frame UI rendering.
    void DisplayDisk(UCanvas* Canvas,float CX,float CY,float R,const FLinearColor& Top,const FLinearColor& Bottom)
    {
        if(R<=0.f) return;
        constexpr int32 Strips=160;
        const float H=2.f*R/Strips;
        for(int32 I=0;I<Strips;++I)
        {
            const float Y=-R+H*(I+.5f);
            const float Half=FMath::Sqrt(FMath::Max(0.f,R*R-Y*Y));
            const float T=(Y+R)/(2.f*R);
            Tile(Canvas,CX-Half,CY-R+H*I,2.f*Half,H+.35f,FMath::Lerp(Top,Bottom,T));
        }
    }

    FLinearColor BingoBallColor(int32 Number)
    {
        static const FLinearColor Palette[]={
            {.06f,.42f,.75f,1.f},{.72f,.07f,.28f,1.f},{.08f,.52f,.36f,1.f},
            {.90f,.42f,.035f,1.f},{.36f,.12f,.72f,1.f}};
        return Palette[FMath::Clamp((Number-1)/15,0,4)];
    }

}

AMiloShowDirector::AMiloShowDirector()
{
    PrimaryActorTick.bCanEverTick = true;
    LoopingActions={FName(TEXT("Idle")),FName(TEXT("Walk")),FName(TEXT("Run")),FName(TEXT("Talk")),
        FName(TEXT("Dance")),FName(TEXT("Listen")),FName(TEXT("Laugh")),FName(TEXT("Think")),
        FName(TEXT("Sneak")),FName(TEXT("WalkBack")),FName(TEXT("Conduct")),FName(TEXT("LookAround"))};
}

void AMiloShowDirector::BeginPlay()
{
    Super::BeginPlay();
    if (!CanUseStandaloneGameControls()) bShowOverlay = false;
    ResolveSceneActors();
    ResolveLightShowActors();
    if(MiloActor) MiloRestRotation=MiloActor->GetActorRotation();
    if(HatActor) HatDeskTransform=HatActor->GetActorTransform();
    if(WandActor) WandDeskTransform=WandActor->GetActorTransform();
    if(DeskBoardActor && DeskActor && DeskBoardActor->GetAttachParentActor()!=DeskActor.Get())
        DeskBoardActor->AttachToActor(DeskActor.Get(),FAttachmentTransformRules::KeepWorldTransform);
    SetDeskVisible(bDeskVisible);
    InitializeBoard();
    SwitchCamera(TEXT("Wide"),0.0f);
    PlayMiloAction(TEXT("Idle"),true);
}

void AMiloShowDirector::ResolveSceneActors()
{
    for (TActorIterator<ASkeletalMeshActor> It(GetWorld());It;++It)
        if (It->ActorHasTag(TEXT("MiloCharacter"))) MiloActor=*It;
    for (TActorIterator<AStaticMeshActor> It(GetWorld());It;++It)
    {
        if (It->ActorHasTag(TEXT("MiloCage"))) CageActor=*It;
        if (It->ActorHasTag(TEXT("MiloBalls"))) BallsActor=*It;
        if (It->ActorHasTag(TEXT("MiloBoard"))) BoardActor=*It;
        if (It->ActorHasTag(TEXT("MiloDesk"))) DeskActor=*It;
        if (It->ActorHasTag(TEXT("MiloDeskBoard"))) DeskBoardActor=*It;
        if (It->ActorHasTag(TEXT("MiloHat"))) HatActor=*It;
        if (It->ActorHasTag(TEXT("MiloWand"))) WandActor=*It;
    }
    for (TActorIterator<ACineCameraActor> It(GetWorld());It;++It)
       for (const FName& Name:CameraOrder)
          if (It->ActorHasTag(FName(*FString::Printf(TEXT("MiloCam_%s"),*Name.ToString())))) Cameras.Add(Name,*It);
    for (TActorIterator<ALight> It(GetWorld());It;++It)
       if (It->ActorHasTag(TEXT("MiloThemeLight")) && !It->ActorHasTag(TEXT("MiloShowSpot")) && It->GetLightComponent())
       {
          ThemeLights.Add(*It);
          ThemeOriginalColors.Add(FLinearColor(It->GetLightComponent()->GetLightColor()));
       }
}

void AMiloShowDirector::ResolveLightShowActors()
{
    ShowSpotStates.Reset();
    ShowAmbientStates.Reset();
    TMap<FName,TWeakObjectPtr<AStaticMeshActor>> Heads;
    for(TActorIterator<AStaticMeshActor> It(GetWorld());It;++It)
    {
        if(!It->ActorHasTag(TEXT("MiloShowHead"))) continue;
        const FName Id=LightShowFixtureId(*It);
        if(!Id.IsNone()) Heads.Add(Id,*It);
    }
    for(TActorIterator<ASpotLight> It(GetWorld());It;++It)
    {
        if(!It->ActorHasTag(TEXT("MiloShowSpot"))) continue;
        USpotLightComponent* Comp=It->SpotLightComponent.Get();
        if(!Comp) continue;
        FManagedShowSpot& S=ShowSpotStates.AddDefaulted_GetRef();
        S.Light=*It;
        S.Id=LightShowFixtureId(*It);
        if(S.Id.IsNone()) S.Id=It->GetFName();
        if(const TWeakObjectPtr<AStaticMeshActor>* Head=Heads.Find(S.Id)) S.Head=*Head;
        S.RestLightTransform=It->GetActorTransform();
        if(S.Head.IsValid())
        {
            S.RestHeadTransform=S.Head->GetActorTransform();
            if(const FName* LensName=ShowSpotLensMaterials.Find(S.Id))
            {
                UStaticMeshComponent* HC=S.Head->GetStaticMeshComponent();
                if(HC)
                    for(int32 Slot=0;Slot<HC->GetNumMaterials();++Slot)
                    {
                        UMaterialInterface* M=HC->GetMaterial(Slot);
                        if(M && M->GetFName()==*LensName)
                        {
                            S.LensMID=HC->CreateDynamicMaterialInstance(Slot);
                            break;
                        }
                    }
            }
        }
        S.BaselineTarget=S.RestLightTransform.GetLocation()+It->GetActorForwardVector()*1000.f;
        if(const FVector* V=ShowSpotBaselineTargets.Find(S.Id))
            if(!V->ContainsNaN()) S.BaselineTarget=*V;
        S.PerformanceTarget=S.BaselineTarget;
        if(const FVector* V=ShowSpotPerformanceTargets.Find(S.Id))
            if(!V->ContainsNaN()) S.PerformanceTarget=*V;
        S.RestColor=S.CurrentColor=FLinearColor(Comp->GetLightColor());
        S.PerformanceColor=S.RestColor;
        if(const FLinearColor* C=ShowSpotPerformanceColors.Find(S.Id)) S.PerformanceColor=*C;
        S.RestIntensity=S.CurrentIntensity=FMath::Max(0.f,Comp->Intensity);
        S.PerformanceIntensity=FMath::Min(65000.f,FMath::Max(S.RestIntensity,2600.f));
        if(const float* V=ShowSpotPerformanceIntensities.Find(S.Id))
            if(FMath::IsFinite(*V)) S.PerformanceIntensity=FMath::Clamp(*V,S.RestIntensity,FMath::Max(S.RestIntensity,65000.f));
        S.PaletteIndex=ShowSpotPaletteIndices.FindRef(S.Id);
    }
    ShowSpotStates.Sort([](const FManagedShowSpot& A,const FManagedShowSpot& B){
        if(A.PaletteIndex!=B.PaletteIndex) return A.PaletteIndex<B.PaletteIndex;
        return A.Id.ToString().Compare(B.Id.ToString(),ESearchCase::IgnoreCase)<0;
    });
    for(TActorIterator<ALight> It(GetWorld());It;++It)
    {
        if(!It->ActorHasTag(TEXT("MiloShowAmbient")) || It->ActorHasTag(TEXT("MiloShowSpot"))) continue;
        ULightComponent* Comp=It->GetLightComponent();
        if(!Comp) continue;
        FManagedShowAmbient& S=ShowAmbientStates.AddDefaulted_GetRef();
        S.Component=Comp;
        S.RestIntensity=S.CurrentIntensity=FMath::Max(0.f,Comp->Intensity);
    }
    ManagedShowSpotCount=ShowSpotStates.Num();
    RestoreLightShowBaselines();
}

FString AMiloShowDirector::GetLightShowPresetLabel() const
{
    switch(LightShowPreset)
    {
        case EMiloLightShowPreset::Magic:return TEXT("Magic violet/cyan");
        case EMiloLightShowPreset::Party:return TEXT("Party magenta/blue/amber");
        case EMiloLightShowPreset::Finale:return TEXT("Finale multicolor");
        default:return TEXT("Warm idle");
    }
}
bool AMiloShowDirector::SetLightShowPreset(EMiloLightShowPreset Preset)
{
    if(ShowSpotStates.IsEmpty() || (Mode==EMiloShowMode::Stopped && Preset!=EMiloLightShowPreset::WarmIdle)) return false;
    switch(Preset)
    {
        case EMiloLightShowPreset::WarmIdle:
            bLightShowChoreography=false;LightShowElapsedSeconds=0.f;break;
        case EMiloLightShowPreset::Magic: case EMiloLightShowPreset::Party: case EMiloLightShowPreset::Finale:break;
        default:return false;
    }
    LightShowPreset=Preset;
    OnLightShowChanged.Broadcast(LightShowPreset,bLightShowChoreography);
    return true;
}
void AMiloShowDirector::CycleLightShowPreset()
{
    switch(LightShowPreset)
    {
        case EMiloLightShowPreset::WarmIdle:SetLightShowPreset(EMiloLightShowPreset::Magic);break;
        case EMiloLightShowPreset::Magic:SetLightShowPreset(EMiloLightShowPreset::Party);break;
        case EMiloLightShowPreset::Party:SetLightShowPreset(EMiloLightShowPreset::Finale);break;
        default:SetLightShowPreset(EMiloLightShowPreset::WarmIdle);break;
    }
}
bool AMiloShowDirector::SetLightShowChoreography(bool bEnabled)
{
    if(ShowSpotStates.IsEmpty() || (bEnabled && Mode==EMiloShowMode::Stopped)) return false;
    if(bEnabled==bLightShowChoreography && (bEnabled || LightShowPreset==EMiloLightShowPreset::WarmIdle)) return true;
    if(bEnabled && LightShowPreset==EMiloLightShowPreset::WarmIdle)
        LightShowPreset=EMiloLightShowPreset::Magic;
    if(!bEnabled) LightShowPreset=EMiloLightShowPreset::WarmIdle;
    LightShowElapsedSeconds=0.f;
    bLightShowChoreography=bEnabled;
    OnLightShowChanged.Broadcast(LightShowPreset,bLightShowChoreography);
    return true;
}
void AMiloShowDirector::ToggleLightShowChoreography()
{
    SetLightShowChoreography(!bLightShowChoreography);
}
void AMiloShowDirector::RestoreLightShowBaselines()
{
    for(FManagedShowSpot& S:ShowSpotStates)
    {
        if(ASpotLight* Light=S.Light.Get())
        {
            if(USpotLightComponent* Comp=Light->SpotLightComponent.Get())
            {
                Comp->SetIntensity(S.RestIntensity);
                Comp->SetLightColor(S.RestColor,false);
            }
            Light->SetActorTransform(S.RestLightTransform,false,nullptr,ETeleportType::TeleportPhysics);
        }
        if(AStaticMeshActor* Head=S.Head.Get()) Head->SetActorTransform(S.RestHeadTransform,false,nullptr,ETeleportType::TeleportPhysics);
        S.CurrentIntensity=S.RestIntensity;
        S.CurrentColor=S.RestColor;
        S.CurrentLensStrength=.24f;
        if(UMaterialInstanceDynamic* Lens=S.LensMID.Get())
        {
            Lens->SetVectorParameterValue(TEXT("ShowLensColor"),S.RestColor);
            Lens->SetScalarParameterValue(TEXT("ShowLensStrength"),S.CurrentLensStrength);
        }
    }
    for(FManagedShowAmbient& S:ShowAmbientStates)
    {
        if(ULightComponent* Comp=S.Component.Get()) Comp->SetIntensity(S.RestIntensity);
        S.CurrentIntensity=S.RestIntensity;
    }
}
void AMiloShowDirector::ResetLightShow()
{
    // Emergency stop is intentionally immediate; ordinary preset transitions
    // below are smooth. Restore authored colors, positions and intensities.
    bLightShowChoreography=false;
    LightShowElapsedSeconds=0.f;
    LightShowPreset=EMiloLightShowPreset::WarmIdle;
    RestoreLightShowBaselines();
    OnLightShowChanged.Broadcast(LightShowPreset,bLightShowChoreography);
}
void AMiloShowDirector::TickLightShow(float DeltaSeconds,bool bAdvanceChoreography)
{
    if(ShowSpotStates.IsEmpty()) return;
    const float Dt=FMath::Clamp(DeltaSeconds,0.f,.25f);
    if(Dt<=0.f) return;
    if(bLightShowChoreography && bAdvanceChoreography) LightShowElapsedSeconds+=Dt;
    const bool bWarm=LightShowPreset==EMiloLightShowPreset::WarmIdle;
    const float Blend=1.f-FMath::Exp(-2.4f*Dt);
    for(FManagedShowSpot& S:ShowSpotStates)
    {
        ASpotLight* Light=S.Light.Get();
        USpotLightComponent* Comp=Light?Light->SpotLightComponent.Get():nullptr;
        if(!Comp) continue;
        const FRotator RestRot=S.RestLightTransform.GetRotation().Rotator();
        const FVector Aim=S.PerformanceTarget-S.RestLightTransform.GetLocation();
        FRotator Desired=bWarm||Aim.IsNearlyZero()?RestRot:Aim.Rotation();
        const float Phase=LightShowElapsedSeconds*(2.f*PI/10.f)+static_cast<float>(S.PaletteIndex)*.70f;
        if(!bWarm && bLightShowChoreography)
        {
            // Continuous 10-second arcs, never abrupt jumps. The baseline
            // performance target is the authored stage/aisle-safe aim.
            Desired.Yaw=FMath::UnwindDegrees(Desired.Yaw+13.f*FMath::Sin(Phase));
            Desired.Pitch=FMath::Clamp(Desired.Pitch+6.f*FMath::Sin(Phase*.65f+.8f),-86.f,86.f);
        }
        FRotator Next=FMath::RInterpTo(Light->GetActorRotation(),Desired,Dt,2.0f);
        if(Next.Equals(Desired,.035f)) Next=Desired;
        // Both actual emitter and visible moving head rotate about the
        // imported head pivot; base and supporting yoke remain fixed.
        FVector Location=S.RestLightTransform.GetLocation();
        if(AStaticMeshActor* Head=S.Head.Get())
        {
            const FQuat Delta=(Next.Quaternion()*S.RestLightTransform.GetRotation().Inverse()).GetNormalized();
            const FVector Pivot=S.RestHeadTransform.GetLocation();
            const FRotator HeadRotation=(Delta*S.RestHeadTransform.GetRotation()).Rotator();
            Head->SetActorLocationAndRotation(Pivot,HeadRotation,false,nullptr,ETeleportType::TeleportPhysics);
            Location=Pivot+Delta.RotateVector(S.RestLightTransform.GetLocation()-Pivot);
        }
        Light->SetActorLocationAndRotation(Location,Next,false,nullptr,ETeleportType::TeleportPhysics);
        const FLinearColor DesiredColor=bWarm?S.RestColor:ShowPalette(LightShowPreset,S.PaletteIndex,LightShowElapsedSeconds,bLightShowChoreography,S.PerformanceColor);
        S.CurrentColor=FMath::Lerp(S.CurrentColor,DesiredColor,Blend);
        if(S.CurrentColor.Equals(DesiredColor,.0015f)) S.CurrentColor=DesiredColor;
        Comp->SetLightColor(S.CurrentColor,false);
        float Strength=0.f;
        if(LightShowPreset==EMiloLightShowPreset::Magic) Strength=.72f;
        else if(LightShowPreset==EMiloLightShowPreset::Party) Strength=.86f;
        else if(LightShowPreset==EMiloLightShowPreset::Finale) Strength=1.f;
        float DesiredIntensity=FMath::Lerp(S.RestIntensity,S.PerformanceIntensity,Strength);
        if(!bWarm && bLightShowChoreography)
            DesiredIntensity*=.82f+.18f*(.5f+.5f*FMath::Sin(Phase*.8f));
        S.CurrentIntensity=FMath::Lerp(S.CurrentIntensity,DesiredIntensity,Blend);
        if(FMath::Abs(S.CurrentIntensity-DesiredIntensity)<.05f) S.CurrentIntensity=DesiredIntensity;
        Comp->SetIntensity(S.CurrentIntensity);
        if(UMaterialInstanceDynamic* Lens=S.LensMID.Get())
        {
            const float DesiredLens=bWarm?.24f:(1.f+1.2f*Strength);
            S.CurrentLensStrength=FMath::Lerp(S.CurrentLensStrength,DesiredLens,Blend);
            if(FMath::Abs(S.CurrentLensStrength-DesiredLens)<.002f) S.CurrentLensStrength=DesiredLens;
            Lens->SetVectorParameterValue(TEXT("ShowLensColor"),S.CurrentColor);
            Lens->SetScalarParameterValue(TEXT("ShowLensStrength"),S.CurrentLensStrength);
        }
    }
    // Optional contrast control applies only to imported tagged ambient
    // lights' intensity, not their F1-F5 theme colors or any user-made light.
    const float AmbientFactor=bWarm?1.f:(bLightShowChoreography?.84f:.90f);
    for(FManagedShowAmbient& S:ShowAmbientStates)
    {
        if(ULightComponent* Comp=S.Component.Get())
        {
            const float Desired=S.RestIntensity*AmbientFactor;
            S.CurrentIntensity=FMath::Lerp(S.CurrentIntensity,Desired,Blend);
            if(FMath::Abs(S.CurrentIntensity-Desired)<.05f) S.CurrentIntensity=Desired;
            Comp->SetIntensity(S.CurrentIntensity);
        }
    }
}

void AMiloShowDirector::SetDeskVisible(bool bVisible)
{
    bDeskVisible=bVisible;
    if(DeskActor)
    {
        DeskActor->SetActorHiddenInGame(!bVisible);
        DeskActor->SetActorEnableCollision(false);
    }
    if(DeskBoardActor)
    {
        DeskBoardActor->SetActorHiddenInGame(!bVisible);
        DeskBoardActor->SetActorEnableCollision(false);
    }
    if(!bMagicPropsAttached)
    {
        if(HatActor) HatActor->SetActorHiddenInGame(!bVisible);
        if(WandActor) WandActor->SetActorHiddenInGame(!bVisible);
    }
}
bool AMiloShowDirector::SetMagicPropsInHands(bool bAttached)
{
    if(!MiloActor || !HatActor || !WandActor) return false;
    USkeletalMeshComponent* Skel=MiloActor->GetSkeletalMeshComponent();
    if(!Skel) return false;
    if(bAttached==bMagicPropsAttached) return true;
    if(!bAttached)
    {
        HatActor->DetachFromActor(FDetachmentTransformRules::KeepWorldTransform);
        WandActor->DetachFromActor(FDetachmentTransformRules::KeepWorldTransform);
        HatActor->SetActorTransform(HatDeskTransform);
        WandActor->SetActorTransform(WandDeskTransform);
        bMagicPropsAttached=false;
        SetDeskVisible(bDeskVisible);
        return true;
    }
    // Preserve the imported V0.6 rig; find bones regardless of FBX dot/underscore
    // normalization. These are adjustable staging attachments, not IK finger grips.
    FName HandRight=NAME_None,HandLeft=NAME_None;
    for(int32 I=0;I<Skel->GetNumBones();++I)
    {
        const FName Bone=Skel->GetBoneName(I);
        const FString N=NormalizedName(Bone);
        if(N==TEXT("handr")) HandRight=Bone;
        if(N==TEXT("handl")) HandLeft=Bone;
    }
    if(HandRight.IsNone() || HandLeft.IsNone()) return false;
    const FRotator Facing(0.f,MiloActor->GetActorRotation().Yaw+MiloModelForwardYaw,0.f);
    const FVector Forward=Facing.Vector();
    HatActor->SetActorLocation(Skel->GetSocketLocation(HandRight)+Forward*4.f+FVector(0,0,18.f));
    HatActor->SetActorRotation(FRotator(0.f,Facing.Yaw,180.f)); // opening upward
    WandActor->SetActorLocation(Skel->GetSocketLocation(HandLeft)+Forward*3.f);
    WandActor->SetActorRotation(FRotator(0.f,Facing.Yaw,0.f)); // grip-centered +Z wand
    HatActor->SetActorEnableCollision(false); WandActor->SetActorEnableCollision(false);
    const bool bHat=HatActor->AttachToComponent(Skel,FAttachmentTransformRules::KeepWorldTransform,HandRight);
    const bool bWand=WandActor->AttachToComponent(Skel,FAttachmentTransformRules::KeepWorldTransform,HandLeft);
    if(!bHat || !bWand)
    {
        HatActor->DetachFromActor(FDetachmentTransformRules::KeepWorldTransform);
        WandActor->DetachFromActor(FDetachmentTransformRules::KeepWorldTransform);
        HatActor->SetActorTransform(HatDeskTransform);WandActor->SetActorTransform(WandDeskTransform);
        return false;
    }
    bMagicPropsAttached=true;
    HatActor->SetActorHiddenInGame(false);WandActor->SetActorHiddenInGame(false);
    return true;
}

void AMiloShowDirector::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);
    if (Mode==EMiloShowMode::Stopped) return;
    TickLightShow(DeltaSeconds,Mode!=EMiloShowMode::Paused);
    if (Mode==EMiloShowMode::Paused) return;
    if (Mode==EMiloShowMode::Live) ShowElapsedSeconds+=DeltaSeconds;
    TickMiloMovement(DeltaSeconds);
    // The transparent cage, ring and supports must never rotate into the
    // display or base. The ball cluster is restricted to safe upright yaw;
    // its local pivot is centered in the symmetric replacement sphere.
    CageImpulse=FMath::Max(0.f,CageImpulse-DeltaSeconds);
    if(BallsActor && CageImpulse>0.f)
        BallsActor->AddActorLocalRotation(FRotator(0.f,62.f*DeltaSeconds,0.f));
    if (bAutoDirector && Mode==EMiloShowMode::Live)
    {
        CameraElapsed+=DeltaSeconds;
        if (CameraElapsed>=AutoCameraSeconds)
        {
            CameraElapsed=0.f;
            AutoCameraIndex=(AutoCameraIndex+1)%4;
            SwitchCamera(CameraOrder[AutoCameraIndex]);
        }
    }
}

void AMiloShowDirector::ChangeMode(EMiloShowMode NewMode)
{
    Mode=NewMode;
    OnModeChanged.Broadcast(Mode);
}
void AMiloShowDirector::StartShow()
{
    if (!CanUseStandaloneGameControls()) return;
    ShowElapsedSeconds=0.0f;
    ChangeMode(EMiloShowMode::Live);
    ApplyCue(TEXT("Welcome"));
}
void AMiloShowDirector::TogglePause()
{
    if (!CanUseStandaloneGameControls()) return;
    if (Mode==EMiloShowMode::Live)
    {
        ChangeMode(EMiloShowMode::Paused);
        if(MiloActor) MiloActor->GetSkeletalMeshComponent()->bPauseAnims=true;
        GetWorldTimerManager().PauseTimer(ActionTimer);
    }
    else if (Mode==EMiloShowMode::Paused)
    {
        ChangeMode(EMiloShowMode::Live);
        if(MiloActor) MiloActor->GetSkeletalMeshComponent()->bPauseAnims=false;
        GetWorldTimerManager().UnPauseTimer(ActionTimer);
    }
}
void AMiloShowDirector::EmergencyStop()
{
    if (!CanUseStandaloneGameControls()) return;
    ResetLightShow();
    ChangeMode(EMiloShowMode::Stopped);
    bAutoDirector=false;
    bMiloMoving=false;
    CageImpulse=0.f;
    GetWorldTimerManager().ClearTimer(ActionTimer);
    if(MiloActor)
    {
        MiloActor->GetSkeletalMeshComponent()->bPauseAnims=true;
        MiloActor->GetSkeletalMeshComponent()->Stop();
    }
    SetCaption(TEXT("REGIE — show gestopt"));
    SwitchCamera(TEXT("Wide"),0.2f);
}
void AMiloShowDirector::Rehearse()
{
    if (!CanUseStandaloneGameControls()) return;
    ChangeMode(EMiloShowMode::Rehearsal);
    if(MiloActor) MiloActor->GetSkeletalMeshComponent()->bPauseAnims=false;
    PlayMiloAction(TEXT("Idle"),true);
    SetCaption(TEXT("Repetitiemodus"));
}
bool AMiloShowDirector::SwitchCamera(FName CameraName,float BlendSeconds)
{
    const TObjectPtr<ACineCameraActor>* Cam=Cameras.Find(CameraName);
    if (!Cam || !(*Cam)) return false;
    APlayerController* PC=UGameplayStatics::GetPlayerController(this,0);
    if (!PC) return false;
    PC->SetViewTargetWithBlend(Cam->Get(), FMath::Max(0.f,BlendSeconds), VTBlend_Cubic);
    ActiveCamera=CameraName;
    CameraElapsed=0.f;
    OnCameraChanged.Broadcast(ActiveCamera);
    return true;
}
void AMiloShowDirector::ApplyCue(FName CueName)
{
    if (!CanUseStandaloneGameControls()) return;
    if (Mode==EMiloShowMode::Stopped) return;
    ActiveCue=CueName;
    if(CueName==TEXT("Welcome"))
    { SetCaption(TEXT("Hallo allemaal! Welkom bij Milo & Friends!")); SwitchCamera(TEXT("Milo")); PlayMiloAction(TEXT("Wave")); }
    else if(CueName==TEXT("Rules"))
    { SetCaption(TEXT("Maak je bingokaart klaar — we gaan beginnen!")); SwitchCamera(TEXT("Milo")); PlayMiloAction(TEXT("Talk")); }
    else if(CueName==TEXT("Round1")) { ResetRound(1); SetCaption(TEXT("Ronde 1 — één rij")); SwitchCamera(TEXT("Wide")); }
    else if(CueName==TEXT("Magic")) { SetCaption(TEXT("Een magisch moment met Milo!")); SetTheme(TEXT("Magico")); SwitchCamera(TEXT("Milo")); if(!PlayMiloActionAuto(TEXT("Magic"))) PlayMiloAction(TEXT("Wave")); }
    else if(CueName==TEXT("Round2")) { ResetRound(2); SetCaption(TEXT("Ronde 2 — twee volle rijen")); SwitchCamera(TEXT("Wide")); }
    else if(CueName==TEXT("Round3")) { ResetRound(3); SetCaption(TEXT("Ronde 3 — vier hoeken")); SwitchCamera(TEXT("Wide")); }
    else if(CueName==TEXT("Finale")) { ResetRound(4); SetTheme(TEXT("Finale")); SetCaption(TEXT("De grote finale — volle kaart!")); SwitchCamera(TEXT("Wide")); if(!PlayMiloActionAuto(TEXT("Cheer"))) PlayMiloAction(TEXT("Wave")); }
    else if(CueName==TEXT("Goodbye"))
    { SetCaption(TEXT("Tot de volgende keer, magische vrienden!")); SwitchCamera(TEXT("Milo")); PlayMiloAction(TEXT("Wave")); }
    OnCueChanged.Broadcast(ActiveCue);
}
void AMiloShowDirector::NextCue()
{
    if (!CanUseStandaloneGameControls()) return;
    int32 Idx=0;
    for(int32 I=0;I<UE_ARRAY_COUNT(CueOrder);++I) if(CueOrder[I]==ActiveCue) { Idx=I;break; }
    if(Idx+1<UE_ARRAY_COUNT(CueOrder)) ApplyCue(CueOrder[Idx+1]);
}
void AMiloShowDirector::SetAutoDirector(bool bEnabled)
{
    bAutoDirector=CanUseStandaloneGameControls() && bEnabled && Mode!=EMiloShowMode::Stopped;
    CameraElapsed=0.f;
}
void AMiloShowDirector::ReturnToIdle()
{
    PlayMiloAction(TEXT("Idle"),true);
}
bool AMiloShowDirector::PlayMiloAction(FName ActionName,bool bLoop)
{
    if (Mode==EMiloShowMode::Stopped || Mode==EMiloShowMode::Paused || !MiloActor) return false;
    const TObjectPtr<UAnimSequence>* Seq=Animations.Find(ActionName);
    if(!Seq || !(*Seq)) return false;
    USkeletalMeshComponent* Comp=MiloActor->GetSkeletalMeshComponent();
    if(!Comp) return false;
    // An explicit action supersedes any pending travel command.
    bMiloMoving=false;
    Comp->bPauseAnims=false;
    GetWorldTimerManager().ClearTimer(ActionTimer);
    Comp->PlayAnimation(Seq->Get(),bLoop);
    ActiveAction=ActionName;
    OnActionChanged.Broadcast(ActiveAction);
    if(!bLoop && ActionName!=TEXT("Idle"))
       GetWorldTimerManager().SetTimer(ActionTimer,this,&AMiloShowDirector::ReturnToIdle,FMath::Max(0.1f,(*Seq)->GetPlayLength()),false);
    return true;
}
TArray<FName> AMiloShowDirector::GetAvailableMiloActions() const
{
    TArray<FName> Result;
    for(const TPair<FName,TObjectPtr<UAnimSequence>>& Item: Animations)
        if(Item.Value) Result.Add(Item.Key);
    Result.Sort([](const FName& A,const FName& B){return A.ToString().Compare(B.ToString(),ESearchCase::IgnoreCase)<0;});
    return Result;
}
bool AMiloShowDirector::IsMiloActionLooping(FName ActionName) const
{
    return ActionName==TEXT("Idle") || ActionName==TEXT("Walk") || ActionName==TEXT("Run")
        || ActionName==TEXT("Dance") || ActionName==TEXT("Listen") || ActionName==TEXT("Talk");
}
bool AMiloShowDirector::PlayMiloActionAuto(FName ActionName)
{
    return PlayMiloAction(ActionName,IsMiloActionLooping(ActionName));
}
bool AMiloShowDirector::CycleMiloAction()
{
    const TArray<FName> Actions=GetAvailableMiloActions();
    if(Actions.IsEmpty()) return false;
    const int32 Idx=Actions.IndexOfByKey(ActiveAction);
    return PlayMiloActionAuto(Actions[(Idx+1)%Actions.Num()]);
}
bool AMiloShowDirector::MoveMiloToStagePosition(FVector Target,float Speed)
{
    if(!MiloActor || Mode==EMiloShowMode::Stopped || Mode==EMiloShowMode::Paused || Target.ContainsNaN() || !FMath::IsFinite(Speed)) return false;
    // The mascot travels on the known stage plane. Clamp to leave clearance at the edge.
    FVector Offset=Target-StageOrigin;
    Offset.Z=0.0;
    const double Length=Offset.Size();
    const double Radius=FMath::Max(20.0,static_cast<double>(StageMovementRadius));
    if(Length>Radius) Offset*=Radius/Length;
    const FVector Destination=StageOrigin+Offset;
    if(FVector::DistSquared2D(MiloActor->GetActorLocation(),Destination)<4.0)
    {
        StopMiloMovement(false);
        return true;
    }
    const float TravelSpeed=FMath::Clamp(Speed,40.0f,320.0f);
    const FName Action=TravelSpeed>=195.f?FName(TEXT("Run")):FName(TEXT("Walk"));
    // Refuse sliding if the needed skeletal animation did not import.
    if(!PlayMiloAction(Action,true)) return false;
    MiloMovementDestination=Destination;
    MiloMovementSpeed=TravelSpeed;
    bMiloMoving=true;
    return true;
}
void AMiloShowDirector::TickMiloMovement(float DeltaSeconds)
{
    if(!bMiloMoving || !IsValid(MiloActor.Get())) return;
    FVector Current=MiloActor->GetActorLocation();
    Current.Z=StageOrigin.Z;
    const FVector Remaining=MiloMovementDestination-Current;
    const double Distance=Remaining.Size();
    const double Step=FMath::Max(0.0,static_cast<double>(MiloMovementSpeed*DeltaSeconds));
    if(Distance<=FMath::Max(Step,2.0))
    {
        MiloActor->SetActorLocation(MiloMovementDestination);
        StopMiloMovement(false);
        return;
    }
    const FVector Direction=Remaining/Distance;
    // The mesh's native face direction is not inevitably +X after FBX conversion.
    const float DesiredYaw=static_cast<float>(FMath::RadiansToDegrees(FMath::Atan2(Direction.Y,Direction.X)))-MiloModelForwardYaw;
    FRotator Facing=MiloRestRotation;
    Facing.Yaw=FMath::UnwindDegrees(DesiredYaw);
    MiloActor->SetActorRotation(FMath::RInterpTo(MiloActor->GetActorRotation(),Facing,DeltaSeconds,8.f));
    MiloActor->SetActorLocation(Current+Direction*Step);
}
void AMiloShowDirector::StopMiloMovement(bool bFaceAudience)
{
    bMiloMoving=false;
    if(!MiloActor) return;
    if(bFaceAudience) MiloActor->SetActorRotation(MiloRestRotation);
    if(Mode!=EMiloShowMode::Stopped && Mode!=EMiloShowMode::Paused) PlayMiloAction(TEXT("Idle"),true);
}
TArray<FName> AMiloShowDirector::GetAvailableMiloMorphTargets() const
{
    TArray<FName> Result;
    if(!MiloActor) return Result;
    const USkeletalMeshComponent* Comp=MiloActor->GetSkeletalMeshComponent();
    const USkeletalMesh* Mesh=Comp?Comp->GetSkeletalMeshAsset():nullptr;
    if(Mesh)
        for(const UMorphTarget* Morph:Mesh->GetMorphTargets())
            if(Morph) Result.Add(Morph->GetFName());
    return Result;
}
FName AMiloShowDirector::ResolveMiloMorphTarget(FName Requested) const
{
    if(Requested.IsNone()) return NAME_None;
    const TArray<FName> Existing=GetAvailableMiloMorphTargets();
    if(Existing.Contains(Requested)) return Requested;
    const FString Wanted=NormalizedName(Requested);
    if(Wanted.IsEmpty()) return NAME_None;
    FName Found=NAME_None;
    // Exact normalized names first. Prefix matching is intentionally unique;
    // two matching targets would make direct weights ambiguous.
    for(const FName& Candidate:Existing)
        if(NormalizedName(Candidate)==Wanted) return Candidate;
    for(const FName& Candidate:Existing)
        if(NormalizedName(Candidate).EndsWith(Wanted,ESearchCase::IgnoreCase))
        {
            if(!Found.IsNone()) return NAME_None;
            Found=Candidate;
        }
    return Found;
}
bool AMiloShowDirector::SetMiloMorphWeight(FName MorphTargetName,float Weight)
{
    if(!MiloActor || (Mode==EMiloShowMode::Stopped && Weight != 0.f) || !FMath::IsFinite(Weight)) return false;
    const FName Target=ResolveMiloMorphTarget(MorphTargetName);
    if(Target.IsNone()) return false;
    USkeletalMeshComponent* Comp=MiloActor->GetSkeletalMeshComponent();
    if(!Comp) return false;
    Comp->SetMorphTarget(Target,FMath::Clamp(Weight,0.0f,1.0f));
    return true;
}
void AMiloShowDirector::ResetMiloMorphs()
{
    if(MiloActor)
        if(USkeletalMeshComponent* Comp=MiloActor->GetSkeletalMeshComponent()) Comp->ClearMorphTargets();
}
bool AMiloShowDirector::SetMiloBlink(float LeftWeight,float RightWeight)
{
    const bool L=SetMiloMorphWeight(TEXT("Blink_L"),LeftWeight);
    const bool R=SetMiloMorphWeight(TEXT("Blink_R"),RightWeight);
    return L||R;
}
bool AMiloShowDirector::SetMiloGaze(float Horizontal,float Vertical)
{
    if(!FMath::IsFinite(Horizontal)||!FMath::IsFinite(Vertical)) return false;
    float X=FMath::Clamp(Horizontal,-1.f,1.f),Y=FMath::Clamp(Vertical,-1.f,1.f);
    const float Len=FMath::Sqrt(X*X+Y*Y);
    if(Len>1.f){X/=Len;Y/=Len;}
    // Both eyes travel synchronously via binocular shape keys, not by overwriting
    // the active skeletal sequence. Authored FacialGaze also uses real eye bones.
    bool bApplied=false;
    bApplied|=SetMiloMorphWeight(TEXT("Gaze_Left"),FMath::Max(0.f,-X));
    bApplied|=SetMiloMorphWeight(TEXT("Gaze_Right"),FMath::Max(0.f,X));
    bApplied|=SetMiloMorphWeight(TEXT("Gaze_Up"),FMath::Max(0.f,Y));
    bApplied|=SetMiloMorphWeight(TEXT("Gaze_Down"),FMath::Max(0.f,-Y));
    return bApplied;
}
bool AMiloShowDirector::NeutralMiloMouth()
{
    bool bApplied=false;
    for(const FName& Key:MouthMorphs) bApplied|=SetMiloMorphWeight(Key,0.0f);
    return bApplied;
}
bool AMiloShowDirector::SetMiloViseme(FName Viseme,float Weight)
{
    if(!FMath::IsFinite(Weight)) return false;
    FString Key=NormalizedName(Viseme);
    if(Key.StartsWith(TEXT("viseme"))) Key.RightChopInline(6);
    if(Key==TEXT("neutral")||Key==TEXT("rest")||Key==TEXT("none")||Key.IsEmpty())
        return NeutralMiloMouth();
    const FName FullName(*FString::Printf(TEXT("Viseme_%s"),*Key.ToUpper()));
    if(FullName!=TEXT("Viseme_AA") && FullName!=TEXT("Viseme_OO")
        && FullName!=TEXT("Viseme_EE") && FullName!=TEXT("Viseme_FV") && FullName!=TEXT("Viseme_MBP"))
        return false;
    if(ResolveMiloMorphTarget(FullName).IsNone()) return false;
    // These anatomical mouth shapes are designed as exclusive poses.
    NeutralMiloMouth();
    return SetMiloMorphWeight(FullName,Weight);
}
bool AMiloShowDirector::SetMiloJawOpen(float Weight)
{
    if(!FMath::IsFinite(Weight) || ResolveMiloMorphTarget(TEXT("JawOpen")).IsNone()) return false;
    NeutralMiloMouth();
    return SetMiloMorphWeight(TEXT("JawOpen"),Weight);
}
int32 AMiloShowDirector::SetMiloExpressionWeights(const TMap<FName,float>& Weights,bool bResetAll)
{
    if(Mode==EMiloShowMode::Stopped) return 0;
    if(bResetAll) ResetMiloMorphs();
    int32 Applied=0;
    for(const TPair<FName,float>& Item:Weights)
        if(SetMiloMorphWeight(Item.Key,Item.Value)) ++Applied;
    return Applied;
}
void AMiloShowDirector::SetCaption(const FString& NewCaption){ Caption=NewCaption; }
void AMiloShowDirector::SetTheme(FName ThemeName)
{
    ActiveTheme=ThemeName;
    for(int32 I=0; I<ThemeLights.Num(); ++I)
    {
        if(!ThemeLights[I]) continue;
        FLinearColor C=ThemeOriginalColors.IsValidIndex(I)?ThemeOriginalColors[I]:FLinearColor::White;
        if(ThemeName==TEXT("Magico")) C=FLinearColor(0.66f,0.25f,1.f);
        else if(ThemeName==TEXT("Ocean")) C=FLinearColor(0.06f,0.72f,1.f);
        else if(ThemeName==TEXT("Finale")) C=I%2?FLinearColor(0.98f,0.52f,0.08f):FLinearColor(0.72f,0.04f,0.13f);
        else if(ThemeName==TEXT("Winter")) C=FLinearColor(0.48f,0.85f,1.f);
        const FLinearColor Baseline=ThemeOriginalColors.IsValidIndex(I)?ThemeOriginalColors[I]:FLinearColor::White;
        ThemeLights[I]->GetLightComponent()->SetLightColor(FMath::Lerp(Baseline,C,.35f),false);
    }
    OnThemeChanged.Broadcast(ActiveTheme);
}
FString AMiloShowDirector::BingoLetter(int32 Number) const
{
    if(Number<1||Number>75) return TEXT("-");
    return FString(TEXT("BINGO")).Mid((Number-1)/15,1);
}
int32 AMiloShowDirector::DrawNumber()
{
    if (!CanUseStandaloneGameControls()) return 0;
    if(Mode==EMiloShowMode::Stopped || Mode==EMiloShowMode::Paused || DrawnNumbers.Num()>=75) return 0;
    TArray<int32> Remaining;
    for(int32 N=1;N<=75;++N) if(!DrawnNumbers.Contains(N)) Remaining.Add(N);
    if(Remaining.IsEmpty()) return 0;
    CurrentNumber=Remaining[FMath::RandRange(0,Remaining.Num()-1)];
    DrawnNumbers.Add(CurrentNumber);
    CageImpulse=3.0f;
    SetCaption(FString::Printf(TEXT("En het volgende nummer is… %s %d!"),*BingoLetter(CurrentNumber),CurrentNumber));
    PlayMiloAction(TEXT("Talk"));
    UpdateBoard();
    OnNumberDrawn.Broadcast(CurrentNumber,CurrentRound);
    return CurrentNumber;
}
bool AMiloShowDirector::UndoNumber()
{
    if (!CanUseStandaloneGameControls()) return false;
    if(DrawnNumbers.IsEmpty()) return false;
    DrawnNumbers.Pop();
    CurrentNumber=DrawnNumbers.IsEmpty()?0:DrawnNumbers.Last();
    UpdateBoard();return true;
}
void AMiloShowDirector::ResetRound(int32 NewRound)
{
    if (!CanUseStandaloneGameControls()) return;
    CurrentRound=FMath::Clamp(NewRound,1,4);
    DrawnNumbers.Reset();
    CurrentNumber=0;
    UpdateBoard();
}
void AMiloShowDirector::NextRound(){if (!CanUseStandaloneGameControls()) return; ResetRound(CurrentRound==4?1:CurrentRound+1);}

void AMiloShowDirector::InitializeBoard()
{
    // Independent render targets: the machine only displays the latest ball,
    // while the show desk always contains the complete 1–75 overview.
    if(BoardActor && BoardActor->GetStaticMeshComponent())
    {
        UStaticMeshComponent* Comp=BoardActor->GetStaticMeshComponent();
        if(UMaterialInterface* Source=Comp->GetMaterial(0))
        {
            BoardMID=UMaterialInstanceDynamic::Create(Source,this);
            BoardTarget=UCanvasRenderTarget2D::CreateCanvasRenderTarget2D(
                this,UCanvasRenderTarget2D::StaticClass(),1024,1024);
            if(BoardMID && BoardTarget)
            {
                Comp->SetMaterial(0,BoardMID);
                BoardTarget->ClearColor=FLinearColor(.018f,.008f,.055f,1.f);
                BoardTarget->OnCanvasRenderTargetUpdate.AddDynamic(this,&AMiloShowDirector::PaintBoard);
                BoardMID->SetTextureParameterValue(TEXT("BoardTexture"),BoardTarget);
            }
        }
    }

    if(DeskBoardActor && DeskBoardActor->GetStaticMeshComponent())
    {
        UStaticMeshComponent* Comp=DeskBoardActor->GetStaticMeshComponent();
        if(UMaterialInterface* Source=Comp->GetMaterial(0))
        {
            DeskBoardMID=UMaterialInstanceDynamic::Create(Source,this);
            // Actual inset is 4.2199 x 0.835 m: roughly a 5.05:1 display.
            DeskBoardTarget=UCanvasRenderTarget2D::CreateCanvasRenderTarget2D(
                this,UCanvasRenderTarget2D::StaticClass(),2048,408);
            if(DeskBoardMID && DeskBoardTarget)
            {
                Comp->SetMaterial(0,DeskBoardMID);
                DeskBoardTarget->ClearColor=FLinearColor(.018f,.008f,.055f,1.f);
                DeskBoardTarget->OnCanvasRenderTargetUpdate.AddDynamic(this,&AMiloShowDirector::PaintDeskBoard);
                DeskBoardMID->SetTextureParameterValue(TEXT("BoardTexture"),DeskBoardTarget);
            }
        }
    }
    UpdateBoard();
}

void AMiloShowDirector::UpdateBoard()
{
    if(BoardTarget) BoardTarget->UpdateResource();
    if(DeskBoardTarget) DeskBoardTarget->UpdateResource();
}

void AMiloShowDirector::PaintBoard(UCanvas* Canvas,int32 Width,int32 Height)
{
    if(!Canvas) return;
    const float W=static_cast<float>(Width), H=static_cast<float>(Height);
    const float R=FMath::Min(W,H)*.40f;
    const float CX=W*.50f,CY=H*.50f;
    Tile(Canvas,0,0,W,H,FLinearColor(.025f,.009f,.066f,1.f));
    // Ready state: intentionally empty round screen until a valid draw.
    if(CurrentNumber<1 || CurrentNumber>75) return;

    const FLinearColor Base=BingoBallColor(CurrentNumber);
    DisplayDisk(Canvas,CX,CY+R*.035f,R*1.025f,FLinearColor(.023f,.012f,.04f),FLinearColor(.004f,.002f,.009f));
    DisplayDisk(Canvas,CX,CY,R,FLinearColor(.48f,.30f,.075f),FLinearColor(.19f,.075f,.013f));
    DisplayDisk(Canvas,CX,CY,R*.976f,FMath::Lerp(Base,FLinearColor::White,.35f),Base*.33f);
    // Soft offset highlight and glossy white number medallion.
    DisplayDisk(Canvas,CX-R*.48f,CY-R*.48f,R*.105f,FLinearColor(.90f,.94f,.98f),FMath::Lerp(Base,FLinearColor::White,.30f));
    DisplayDisk(Canvas,CX,CY,R*.605f,FLinearColor(.56f,.60f,.67f),FLinearColor(.33f,.36f,.42f));
    DisplayDisk(Canvas,CX,CY,R*.575f,FLinearColor(.97f,.97f,.94f),FLinearColor(.76f,.82f,.89f));
    const FLinearColor Ink(.025f,.018f,.065f);
    FitText(Canvas,BingoLetter(CurrentNumber),CX,CY-R*.30f,R*.38f,R*.26f,Ink);
    FitText(Canvas,FString::FromInt(CurrentNumber),CX,CY+R*.11f,R*.88f,R*.54f,Ink);
}

void AMiloShowDirector::PaintDeskBoard(UCanvas* Canvas,int32 Width,int32 Height)
{
    if(!Canvas) return;
    const float W=static_cast<float>(Width), H=static_cast<float>(Height);
    const FLinearColor Gold(1.f,.76f,.26f), White(.91f,.91f,1.f), Dim(.45f,.48f,.63f);
    Tile(Canvas,0,0,W,H,FLinearColor(.017f,.006f,.048f,1.f));
    // Render a wide 75-number board with an unobtrusive show/round header.
    Tile(Canvas,W*.025f,H*.035f,W*.95f,H*.13f,FLinearColor(.14f,.043f,.24f));
    FitText(Canvas,TEXT("MILO & FRIENDS  •  BINGOSHOW"),W*.28f,H*.10f,W*.47f,H*.086f,Gold);
    FitText(Canvas,FString::Printf(TEXT("RONDE %d / 4      GETROKKEN %d / 75"),CurrentRound,DrawnNumbers.Num()),W*.75f,H*.10f,W*.42f,H*.086f,White);
    const float X0=W*.028f,Y0=H*.194f,GapX=W*.0040f,GapY=H*.015f;
    const float CellW=(W*.944f-GapX*15.f)/16.f;
    const float CellH=(H*.75f-GapY*4.f)/5.f;
    for(int32 Row=0;Row<5;++Row)
    {
        const float Y=Y0+Row*(CellH+GapY);
        const FLinearColor LetterColor=BingoBallColor(Row*15+1);
        Tile(Canvas,X0,Y,CellW,CellH,LetterColor*.73f);
        FitText(Canvas,FString(TEXT("BINGO")).Mid(Row,1),X0+CellW*.5f,Y+CellH*.5f,CellW*.72f,CellH*.66f,White);
        for(int32 Col=1;Col<=15;++Col)
        {
            const int32 N=Row*15+Col;
            const bool bDrawn=DrawnNumbers.Contains(N), bLatest=N==CurrentNumber;
            const float X=X0+Col*(CellW+GapX);
            const FLinearColor Bg=bLatest?Gold:bDrawn?FMath::Lerp(LetterColor,FLinearColor(.18f,.12f,.37f),.20f):FLinearColor(.045f,.027f,.105f);
            Tile(Canvas,X,Y,CellW,CellH,Bg);
            FitText(Canvas,FString::FromInt(N),X+CellW*.5f,Y+CellH*.5f,CellW*.75f,CellH*.65f,bLatest?FLinearColor(.04f,.019f,.06f):bDrawn?White:Dim);
        }
    }
}


bool AMiloShowDirector::CanUseStandaloneGameControls() const
{
    return FParse::Param(FCommandLine::Get(), TEXT("MiloStandaloneRehearsal")) &&
        !FParse::Param(FCommandLine::Get(), TEXT("MiloPlatformStudio"));
}

bool AMiloShowDirector::ApplyPlatformProjection(int32 Round, const TArray<int32>& Numbers,
    int32 LastNumber, bool bHold, bool bEnded)
{
    check(IsInGameThread());
    if (CanUseStandaloneGameControls() || Round < 0 || Round > 4 || Numbers.Num() > 75 ||
        (LastNumber != 0 && !Numbers.Contains(LastNumber))) return false;
    TSet<int32> Unique;
    for (int32 N : Numbers) { if (N < 1 || N > 75 || Unique.Contains(N)) return false; Unique.Add(N); }
    const bool bBoardChanged = CurrentRound != Round || CurrentNumber != LastNumber || DrawnNumbers != Numbers;
    CurrentRound = Round;
    DrawnNumbers = Numbers;
    CurrentNumber = LastNumber;
    bAutoDirector = false; // Camera ownership stays with the platform operator.
    const EMiloShowMode Desired = bEnded ? EMiloShowMode::Stopped : bHold ? EMiloShowMode::Paused : EMiloShowMode::Live;
    if (Desired != Mode) ChangeMode(Desired);
    if (MiloActor && MiloActor->GetSkeletalMeshComponent()) MiloActor->GetSkeletalMeshComponent()->bPauseAnims = bHold || bEnded;
    if (bHold || bEnded) { CageImpulse = 0.f; NeutralMiloMouth(); }
    if (bBoardChanged) UpdateBoard();
    // Intentionally no OnNumberDrawn/OnCueChanged, random draw, speech, winner or entrance event.
    return true;
}

void AMiloShowDirector::PlatformSpin()
{
    check(IsInGameThread());
    if (!CanUseStandaloneGameControls() && Mode == EMiloShowMode::Live) CageImpulse = .8f;
}

bool AMiloShowDirector::PlatformReveal(int32 OfficialNumber)
{
    check(IsInGameThread());
    if (CanUseStandaloneGameControls() || Mode != EMiloShowMode::Live ||
        OfficialNumber != CurrentNumber || !DrawnNumbers.Contains(OfficialNumber)) return false;
    // Presentation only. The board already contains this confirmed ball from the snapshot.
    // Never call DrawNumber, OnNumberDrawn, ApplyCue or any audio/event replay path here.
    CageImpulse = .6f;
    if (!PlayMiloAction(TEXT("Point"))) PlayMiloAction(TEXT("Idle"),true);
    UpdateBoard();
    return true;
}

void AMiloShowDirector::PlatformDisconnect()
{
    check(IsInGameThread());
    CageImpulse = 0.f;
    bAutoDirector = false;
    bMiloMoving = false;
    NeutralMiloMouth();
    GetWorldTimerManager().PauseTimer(ActionTimer);
    if (MiloActor && MiloActor->GetSkeletalMeshComponent()) MiloActor->GetSkeletalMeshComponent()->bPauseAnims = true;
    // This is a local presentation hold; it never clears a server pause or call/bingo block.
    if (Mode != EMiloShowMode::Stopped && Mode != EMiloShowMode::Paused) ChangeMode(EMiloShowMode::Paused);
}
