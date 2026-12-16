#pragma once
#include "CoreMinimal.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Components/StaticMeshComponent.h"
#include "Components/RectLightComponent.h"
#include "Components/SpotLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "UObject/StrongObjectPtr.h"
#include "UObject/UnrealType.h"
#include "V14Sign.h"
#include "V22Gala.h"

// Bind to the actual emitters and optical geometry of L_StudioV4, not their
// editor-only display names. All edits are temporary and reversed at shutdown.
class FV22Licht
{
    using EScene=V22Score::Scene;
    using FScore=V22Score::State;
    static EScene Type(const FString& Key)
    {
        if(Key==TEXT("ball")) return EScene::Ball;
        if(Key==TEXT("control")) return EScene::Check;
        if(Key==TEXT("false")) return EScene::Rejected;
        if(Key==TEXT("bingo")) return EScene::Win;
        if(Key==TEXT("opening")) return EScene::Open;
        if(Key==TEXT("beach")) return EScene::Coast;
        if(Key==TEXT("prize")) return EScene::Prize;
        if(Key==TEXT("caller")) return EScene::Talk;
        if(Key==TEXT("gallery")) return EScene::Gallery;
        if(Key==TEXT("intro")) return EScene::Intro;
        if(Key==TEXT("hold")) return EScene::Hold;
        if(Key==TEXT("finale")) return EScene::Finale;
        if(Key==TEXT("wait")) return EScene::Wait;
        if(Key==TEXT("plingo") || Key==TEXT("race") || Key==TEXT("stack") ||
           Key==TEXT("wheel") || Key==TEXT("case") || Key==TEXT("pusher") ||
           Key==TEXT("midnight")) return EScene::Game;
        return EScene::Idle;
    }

    // Read authoring values once. Fog and photometric units stay exactly as
    // stored in this map. The lighting score only multiplies original levels.
    static float Scalar(const UObject* Object,const FName Name)
    {
        auto* Property=FindFProperty<FFloatProperty>(Object->GetClass(),Name);
        return Property?Property->GetPropertyValue_InContainer(Object):0.f;
    }
    struct FMount
    {
        TWeakObjectPtr<USceneComponent> Part;
        FTransform Start=FTransform::Identity;
        EComponentMobility::Type OldMobility=EComponentMobility::Movable;
        bool bShown=false;
        void Bind(USceneComponent* C)
        {
            if(!C)return;
            Part=C;
            Start=C->GetComponentTransform();
            OldMobility=C->Mobility;
            bShown=C->IsVisible();
            if(OldMobility!=EComponentMobility::Movable) C->SetMobility(EComponentMobility::Movable);
        }
        void Aim(const FVector& Position,const FQuat& Orientation)
        {
            if(auto* C=Part.Get())
                C->SetWorldLocationAndRotation(Position,Orientation,false,nullptr,ETeleportType::TeleportPhysics);
        }
        void Restore()
        {
            if(auto* C=Part.Get())
            {
                C->SetWorldTransform(Start,false,nullptr,ETeleportType::TeleportPhysics);
                if(C->IsVisible()!=bShown) C->SetVisibility(bShown);
                if(OldMobility!=EComponentMobility::Movable) C->SetMobility(OldMobility);
            }
            Part.Reset();
        }
    };
    struct FSwatch
    {
        TWeakObjectPtr<UStaticMeshComponent> Mesh;
        TStrongObjectPtr<UMaterialInterface> Original;
        TWeakObjectPtr<UMaterialInstanceDynamic> Live;
        int32 Slot=0;
        void Bind(UStaticMeshComponent* C,int32 Index)
        {
            UMaterialInterface* M=C->GetMaterial(Index);
            if(!M) return;
            if(auto* Dynamic=UMaterialInstanceDynamic::Create(M,C))
            {
                Original.Reset(M);Live=Dynamic;Mesh=C;Slot=Index;
                C->SetMaterial(Index,Dynamic);
            }
        }
        void Restore()
        {
            if(Mesh.IsValid()&&Original.IsValid())Mesh->SetMaterial(Slot,Original.Get());
            Original.Reset();Live.Reset();Mesh.Reset();
        }
    };
    struct FFixture
    {
        FMount Spot,Head,Yoke,Volume;
        FSwatch Beam,Lens;
        TWeakObjectPtr<USpotLightComponent> Source;
        FLinearColor Hue=FLinearColor::White;
        float Cd=0.f;
        float Phase=0.f;
        bool bFloor=false, bFixed=false;
        void Bind(USpotLightComponent* C,UStaticMeshComponent* Shaft,UStaticMeshComponent* Body,UStaticMeshComponent* Arm)
        {
            Spot.Bind(C);
            Source=C;
            Cd=Scalar(C,TEXT("Intensity"));
            Hue=C->GetLightColor();
            const FVector P=Spot.Start.GetLocation();
            bFloor=P.Z<190.;
            bFixed=!Shaft;
            Phase=float(.0027*P.X+.0031*FMath::Abs(P.Y));
            if(!Shaft) return;
            Volume.Bind(Shaft);
            Head.Bind(Body);
            Yoke.Bind(Arm);
            Beam.Bind(Shaft,0);
            if(Body)
            {
                for(int32 I=0;I<Body->GetNumMaterials();++I)
                {
                    auto* M=Body->GetMaterial(I);
                    if(!M)continue;
                    const FString Name=M->GetName();
                    if(Name.StartsWith(TEXT("MI_V5_Fresnel")) || Name.StartsWith(TEXT("MI_V6FloorTint")))
                    {Lens.Bind(Body,I);break;}
                }
            }
        }
        void Update(const FScore& S,float Master=1.f)
        {
            auto* Light=Source.Get();
            if(!Light)return;
            const FVector P=Spot.Start.GetLocation();
            const float Side=P.Y>0.?1.f:-1.f;
            const float A=S.K*.58f+Phase+.71f*S.Variant;
            const float Crest=.5f+.5f*FMath::Cos(1.38f*A+Side*.38f);
            if(bFixed)
            {
                const float Pulse=.98f+.085f*S.Move*Crest+.10f*S.Chase*Crest;
                Light->SetLightColor(FLinearColor(1.f,.675f,.36f));
                Light->SetIntensity(Cd*S.House*Pulse*Master);
                return;
            }
            const FVector Pivot=Head.Part.IsValid()?Head.Start.GetLocation():P;
            const FRotator Rest=Spot.Start.GetRotation().Rotator();
            FRotator Aim=Rest;
            // Phase-staggered pairs move in mirror. Floor beams stay above
            // the desk. A soft sweep follows the drum, never the presenter's eyes.
            const float Fan=FMath::Sin(A+.18f*Side);
            if(bFloor)
            {
                Aim.Yaw=Rest.Yaw+Side*S.Move*54.f*Fan;
                Aim.Pitch=FMath::Clamp(Rest.Pitch+10.*S.Move*FMath::Cos(A*1.35f),49.,81.);
                if(S.Drum>0.f && Side<0.f)
                {
                    const double Pan=(FVector(30.,-470.,830.)-Pivot).Rotation().Yaw;
                    Aim.Yaw+=FMath::UnwindDegrees(Pan-Aim.Yaw)*S.Drum*.84;
                    Aim.Pitch=FMath::Lerp(Aim.Pitch,67.,S.Drum);
                }
            }
            else
            {
                Aim.Yaw=Rest.Yaw+Side*S.Move*24.f*Fan;
                Aim.Pitch=FMath::Clamp(Rest.Pitch+S.Move*9.f*FMath::Cos(A*1.15f),-78.,-15.);
            }
            const FQuat Rotation=Aim.Quaternion();
            const FVector Origin=Pivot+Rotation.GetAxisX()*(Head.Part.IsValid()?(P-Pivot).Size():0.);
            Spot.Aim(Origin,Rotation);
            Volume.Aim(Origin,Rotation);
            if(Head.Part.IsValid())
                Head.Aim(Pivot,Rotation*Spot.Start.GetRotation().Inverse()*Head.Start.GetRotation());
            if(Yoke.Part.IsValid())
                Yoke.Aim(Yoke.Start.GetLocation(),FRotator(0.,Aim.Yaw,0.).Quaternion());

            const FLinearColor Ice(.055f,.32f,1.f);
            const FLinearColor Purple(.46f,.075f,.96f);
            const FLinearColor Amber(1.f,.545f,.152f);
            const float Warm=FMath::Clamp((S.Amber+.25f*Crest)*(1.f-.75f*S.Drum),0.f,.97f);
            const FLinearColor Cool=Ice*(1.f-S.Violet)+Purple*S.Violet;
            const FLinearColor Color=Cool*(1.f-Warm)+Amber*Warm;
            const float Power=S.Beam*(.80f+.28f*Crest);
            const float Gain=.66f+.56f*Power;
            Light->SetLightColor(Color);
            Light->SetIntensity(Cd*Gain*Master);
            if(auto* M=Beam.Live.Get())
            {
                M->SetVectorParameterValue(TEXT("BeamColor"),Color);
                M->SetScalarParameterValue(TEXT("CueDimmer"),.06f*Master+Power*(bFloor?.66f:.59f)*Master);
            }
            if(auto* M=Lens.Live.Get())
            {
                M->SetVectorParameterValue(TEXT("EmissiveColor"),Color);
                M->SetScalarParameterValue(TEXT("EmissiveStrength"),(2.8f+Power*3.9f)*Master);
            }
        }
        void Restore()
        {
            Beam.Restore();Lens.Restore();
            if(auto* L=Source.Get()){L->SetLightColor(Hue);L->SetIntensity(Cd);}
            Volume.Restore();Head.Restore();Yoke.Restore();Spot.Restore();
        }
    };

    // Coordinates are also checked directly against L_StudioV4 in the binding
    // test. Never include the unchanging face key, the game fill or V15 panels.
    enum class EArea { Arch, Tier, Desk, Draw, Trim, Gift, Halo, None };
    struct FArea
    {
        EArea Group=EArea::None;
        TWeakObjectPtr<URectLightComponent> Rect;
        FMount Pose;
        float Cd=0.f;
        static EArea Classify(const FVector& P)
        {
            const FVector V(P.X,FMath::Abs(P.Y),P.Z);
            auto At=[&](double X,double Y,double Z){return V.Equals(FVector(X,Y,Z),1.2);};
            if(At(-862.,694.,981.)||At(-868.,1278.,839.)||At(-152.,682.,973.)||At(-158.,1261.,830.)||
               At(578.,693.,947.)||At(572.,1276.,784.)||At(920.,915.,938.))return EArea::Arch;
            if(At(-560.,775.,486.)||At(-150.,775.,486.)||At(280.,775.,486.)||
               At(-210.,1360.,481.)||At(200.,1360.,481.)||At(630.,1360.,481.))return EArea::Tier;
            if(At(-155.,198.,162.)||At(-207.,80.,109.))return EArea::Desk;
            if(At(-66.,596.,304.)||At(-51.,316.,278.)||At(-66.,587.,177.))return EArea::Draw;
            if(At(-475.,523.,31.))return EArea::Trim;
            if(At(-141.,630.,207.)||At(-180.,595.,305.))return EArea::Gift;
            if(At(678.,1170.,644.))return EArea::Halo;
            return EArea::None;
        }
        void Bind(URectLightComponent* Lamp,EArea Zone)
        {
            Pose.Bind(Lamp);Rect=Lamp;Group=Zone;Cd=Scalar(Lamp,TEXT("Intensity"));
        }
        void Update(const FScore& S,float Master=1.f)
        {
            if(!Rect.IsValid())return;
            const FVector P=Pose.Start.GetLocation();
            float Level=1.f;
            switch(Group)
            {
            case EArea::Arch:
            {
                const float Radius=FMath::Abs(float(P.Y))/1350.f;
                const float Wave=S.ArchPosition;
                const float Offset=Wave-Radius;
                Level=S.Gold*(1.015f+.24f*S.Arch*FMath::Exp(-28.f*Offset*Offset));
                break;
            }
            case EArea::Tier: Level=S.Crowds;break;
            case EArea::Desk: Level=1.f+.26f*S.Medal+.11f*S.Focus;break;
            case EArea::Draw: Level=1.f+.20f*S.Drum;break;
            case EArea::Trim: Level=1.f+.17f*S.Medal+.17f*S.Party;break;
            case EArea::Gift: Level=1.f+.28f*S.Price;break;
            case EArea::Halo: Level=.89f+.32f*S.Stars;break;
            default:break;
            }
            Rect->SetIntensity(Cd*Level*Master);
        }
        void Restore()
        {
            if(Rect.IsValid())Rect->SetIntensity(Cd);
            Pose.Restore();
        }
    };

    FV22Gala Effects;
    TArray<FFixture> Lamps;
    TArray<FArea> Groups;
    TWeakObjectPtr<UStaticMeshComponent> Rim;
    float OldClock=0.f;
    TWeakObjectPtr<UExponentialHeightFogComponent> Haze;
    float OriginalDensity=.01f;
    FMount FogMount;
    static UStaticMeshComponent* Nearest(const TArray<UStaticMeshComponent*>& Items,const FVector& P,double Dist)
    {
        UStaticMeshComponent* Best=nullptr;
        for(auto* M:Items)
        {
            const double Gap=(M->GetComponentLocation()-P).Size();
            if(Gap<Dist){Best=M;Dist=Gap;}
        }
        return Best;
    }

public:
    bool Init(UWorld* W,UMaterialInterface* Material)
    {
        Restore();
        if(!W||!Material)return false;
        TArray<UStaticMeshComponent*> Shafts,Heads,Yokes;
        TArray<USpotLightComponent*> Sources;
        for(TActorIterator<AActor> It(W);It;++It)
        {
            if(auto* A=Cast<AStaticMeshActor>(*It))
            {
                auto* C=A->GetStaticMeshComponent();
                if(!C||!C->GetStaticMesh())continue;
                const FString Name=C->GetStaticMesh()->GetName();
                if(Name==TEXT("SM_V5OpticalSlices")) Shafts.Add(C);
                if(Name==TEXT("SM_V6FloorHead") || (Name.StartsWith(TEXT("MH_"))&&Name.EndsWith(TEXT("_Head")))) Heads.Add(C);
                if(Name==TEXT("SM_V6FloorYoke")) Yokes.Add(C);
                if(Name==TEXT("SM_V9_StageLighting"))
                {
                    Rim=C;
                    const auto& Data=C->GetCustomPrimitiveData().Data;
                    OldClock=Data.Num()?Data[0]:0.f;
                }
                continue;
            }
            if(auto* Spot=It->FindComponentByClass<USpotLightComponent>()) Sources.Add(Spot);
            if(auto* Rect=It->FindComponentByClass<URectLightComponent>())
            {
                const EArea Area=FArea::Classify(Rect->GetComponentLocation());
                if(Area!=EArea::None) Groups.AddDefaulted_GetRef().Bind(Rect,Area);
            }
            if(!Haze.IsValid())
            {
                if(auto* Fog=It->FindComponentByClass<UExponentialHeightFogComponent>())
                {
                    Haze=Fog; FogMount.Bind(Fog);
                    OriginalDensity=Scalar(Fog,TEXT("FogDensity"));
                }
            }
        }
        int32 Floor=0,Roof=0,Fixed=0;
        for(auto* Source:Sources)
        {
            const FVector P=Source->GetComponentLocation();
            auto* Shaft=Nearest(Shafts,P,65.);
            auto* Head=Shaft?Nearest(Heads,P,51.):nullptr;
            auto* Arm=(Head&&P.Z<190.)?Nearest(Yokes,Head->GetComponentLocation(),43.):nullptr;
            if(Shaft) {if(P.Z<190.)++Floor;else ++Roof;} else ++Fixed;
            Lamps.AddDefaulted_GetRef().Bind(Source,Shaft,Head,Arm);
        }
        const bool bGala=Effects.Init(W,Material);
        const bool bValid=bGala && Rim.IsValid() && Haze.IsValid() && Floor==8 && Roof==12 && Fixed==24 && Groups.Num()>=36;
        UE_LOG(LogTemp,Display,TEXT("V22 LIGHT | floor %d/8 | rig %d/12 | warm %d/24 | soft %d | haze %d | trim %d | gala %d"),
            Floor,Roof,Fixed,Groups.Num(),int(Haze.IsValid()),int(Rim.IsValid()),int(bGala));
        if(!bValid) UE_LOG(LogTemp,Warning,TEXT("V22 LIGHT | incomplete bindings, check the V15 source level."));
        return bValid;
    }
    void Tick(float Clock,const FString& Kind,bool bCue,float Time,float Length,float Duration,
              int32 Number,FV14Sign& Sign,bool bRustig=false,bool bRepeat=false,bool bFinalGame=false,float Master=1.f,const FString& Effect=FString(),float EffectTime=-1.f)
    {
        const auto Current=bCue ? Type(Kind) : EScene::Idle;
        auto State=V22Score::Sample(Current,Clock,bCue?FMath::Clamp(Time,0.f,Length):0.f,Duration,Number,bRustig,bRepeat,bFinalGame);
        Master=FMath::Clamp(Master,0.f,1.f);State.Sign*=Master;
        if(!bRustig&&EffectTime>=0.f){if(Effect==TEXT("sparks"))State.Sparks=EffectTime;if(Effect==TEXT("confetti"))State.Confetti=EffectTime;}
        Sign.StudioScore(State,bRustig);
        if(Rim.IsValid()) Rim->SetCustomPrimitiveDataFloat(0,State.Rim);
        if(Haze.IsValid()) Haze->SetFogDensity(FMath::Clamp(OriginalDensity*State.Fog,0.f,.036f));
        for(auto& L:Lamps)L.Update(State,Master);
        for(auto& G:Groups)G.Update(State,Master);
        Effects.Tick(State);
    }
    // An approved live-call visual can use the existing effects while every
    // light and gameplay hold remains unchanged. No general held cue is freed.
    void TickPlatformCallStarsV51(float Elapsed)
    {
        V22Score::State State;State.K=Elapsed;State.Stars=1.f;State.Sparks=Elapsed;Effects.Tick(State);
    }
    void Restore()
    {
        Effects.Restore();
        if(Rim.IsValid())Rim->SetCustomPrimitiveDataFloat(0,OldClock);
        if(Haze.IsValid())Haze->SetFogDensity(OriginalDensity);
        FogMount.Restore();
        Haze.Reset();Rim.Reset();
        for(auto& L:Lamps)L.Restore();
        for(auto& G:Groups)G.Restore();
        Lamps.Reset();Groups.Reset();
    }
};
