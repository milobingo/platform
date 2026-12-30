#pragma once
#include "CoreMinimal.h"
#include "Engine/World.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/StaticMesh.h"
#include "EngineUtils.h"
#include "Components/StaticMeshComponent.h"
#include "ProceduralMeshComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/MemoryReader.h"
#include "VLicht.h"
#include "V22Partituur.h"
#include "Components/RectLightComponent.h"
#include "VlampieDecor.h"

// A permanent physical sign, independent of the lifetime of a game cue.
// Only the eight bulb materials change during playback.
class FV14Sign
{
    TWeakObjectPtr<AActor> Mount;
    TWeakObjectPtr<UStaticMeshComponent> Prior;
    TWeakObjectPtr<UMaterialInstanceDynamic> Bulbs[8];
    float Last[8]={};
    bool bPriorVisible=false;
    V14Bulbs::Mode Mode=V14Bulbs::Mode::Auto;
    float SwitchTime=-10.f;
    float SwitchPower[8]={};
    TOptional<FLinearColor> SignColor;

    bool BuildDlb(UProceduralMeshComponent* Mesh,UMaterialInterface* Material,const FString& File,
        bool bSign,VlampieDecor::FMeshBudget& Budget)
    {
        TArray<uint8> Bytes;
        if (!Budget.Read(File,Bytes) || FMemory::Memcmp(Bytes.GetData(),"DLB2",4)!=0) return false;
        FMemoryReader In(Bytes);
        In.Seek(4);
        int32 Parts=0;In<<Parts;
        if (bSign ? Parts!=20 : (Parts<1 || Parts>32)) return false;
        const double Units=bSign?245.:100.;
        int32 Triangles=0;
        for(int32 Part=0;Part<Parts;++Part)
        {
            if (In.Tell()+44>Bytes.Num()) return false;
            int32 Zone=-1,Verts=0,Count=0;
            In<<Zone<<Verts<<Count;
            if(bSign && Part>=12)
            {
                if(Zone<0 || Zone>7 || Bulbs[Zone].IsValid()) return false;
            }
            else if(Zone!=-1) return false;
            if (Verts<3 || Verts>65535 || Count<3 || Count%3 || Count>500000 ||
                Count/3>Budget.TrianglesLeft || In.Tell()+32+18LL*Verts+2LL*Count>Bytes.Num()) return false;
            Budget.TrianglesLeft-=Count/3;
            float C[8];In.Serialize(C,sizeof(C));
            for(int32 K=0;K<8;++K)
                if(!FMath::IsFinite(C[K]) || C[K]<0.f || C[K]>(K>=3 && K<6 ? 16.f : 1.f)) return false;
            TArray<FVector> P,N;
            TArray<int32> I;
            P.Reserve(Verts);N.Reserve(Verts);I.Reserve(Count);
            for (int32 J=0;J<Verts;++J)
            {
                float V[3];In.Serialize(V,sizeof(V));
                for (float Axis:V) if(!FMath::IsFinite(Axis)||FMath::Abs(Axis)>3.f) return false;
                P.Emplace(V[0]*Units,V[1]*Units,V[2]*Units);
            }
            for (int32 J=0;J<Verts;++J)
            {
                int16 V[3];In.Serialize(V,sizeof(V));
                const FVector Normal(V[0]/32767.,V[1]/32767.,V[2]/32767.);
                if(Normal.SizeSquared()<.81 || Normal.SizeSquared()>1.21) return false;
                N.Add(Normal);
            }
            for (int32 J=0;J<Count;++J)
            {
                uint16 Index=0;In<<Index;
                if (Index>=Verts) return false;
                if (J%3==2)
                {
                    const FVector A=P[I[J-2]]-P[Index],B=P[I[J-1]]-P[Index];
                    if(FVector::CrossProduct(A,B).SizeSquared()<=0.) return false;
                }
                I.Add(Index);
            }
            if (In.IsError()) return false;
            Mesh->CreateMeshSection(Part,P,I,N,TArray<FVector2D>(),TArray<FColor>(),TArray<FProcMeshTangent>(),false);
            auto* MI=UMaterialInstanceDynamic::Create(Material,Mesh);
            if (!MI) return false;
            MI->SetVectorParameterValue(TEXT("Tint"),FLinearColor(C[0],C[1],C[2]));
            MI->SetVectorParameterValue(TEXT("Lamp"),FLinearColor(C[3],C[4],C[5]));
            MI->SetScalarParameterValue(TEXT("Metaal"),C[6]);
            MI->SetScalarParameterValue(TEXT("Ruw"),C[7]);
            Mesh->SetMaterial(Part,MI);
            if(bSign && Part<12) Metal[Part]=MI;
            if (Zone>=0)
            {
                Bulbs[Zone]=MI;
                MI->SetVectorParameterValue(TEXT("Lamp"),FLinearColor(2.40f*C[3],1.32f*C[3],.45f*C[3]));
                Last[Zone]=C[3];
            }
            Triangles+=Count/3;
        }
        if (In.Tell()!=Bytes.Num() || In.IsError()) return false;
        if(bSign)
        {
            for(const auto& B:Bulbs) if (!B.IsValid()) return false;
            UE_LOG(LogTemp,Display,TEXT("V14 SIGN DATA | %d sections | %d triangles"),Parts,Triangles);
        }
        return true;
    }

    // Lighting values are shared by gameplay and the promo. The first line holds
    // fill, panel intensity in cd, metallic fraction and surface roughness.
    TWeakObjectPtr<UMaterialInstanceDynamic> Metal[12];
    TWeakObjectPtr<URectLightComponent> Panels[3];
    float Fill=1.17f, Intensity=166.f, Metallic=.69f, Roughness=.245f;
    float PreviousLevel=-1.f;

    bool CreatePanels(AActor* Owner,USceneComponent* Parent)
    {
        for(int32 I=0;I<3;++I)
        {
            auto* Light=NewObject<URectLightComponent>(Owner);
            if(!Light)return false;
            Light->SetMobility(EComponentMobility::Movable);
            Light->SetupAttachment(Parent);
            const double Side=I-1.;
            const FVector Offset(I==1 ? -444. : -380.,Side*426.,I==1 ? -139. : 170.);
            const FVector Focus(-5.,Side*345.,I==1 ? 8. : -29.);
            Light->SetRelativeLocationAndRotation(Offset,(Focus-Offset).Rotation());
            Light->SetCastShadows(false);
            Light->SetLightColor(I==1 ? FLinearColor(1.f,.92f,.77f) : FLinearColor(1.f,.855f,.64f));
            Light->SetIntensityUnits(ELightUnits::Candelas);
            Light->SetSourceWidth(I==1 ? 375.f : 293.f);
            Light->SetSourceHeight(I==1 ? 112.f : 136.f);
            Light->SetAttenuationRadius(I==1 ? 615.f : 590.f);
            Light->SetIntensity(Intensity);
            Light->RegisterComponent();
            if(!Light->IsRegistered())return false;
            Panels[I]=Light;
        }
        return true;
    }

    static UProceduralMeshComponent* NewMesh(AActor* Owner)
    {
        auto* Mesh=NewObject<UProceduralMeshComponent>(Owner);
        if(!Mesh) return nullptr;
        Mesh->SetMobility(EComponentMobility::Movable);
        Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Mesh->SetGenerateOverlapEvents(false);
        Mesh->SetCanEverAffectNavigation(false);
        Mesh->SetCastShadow(false);
        return Mesh;
    }

    // Validate the entire decor before registering any geometry. Every component
    // shares one owner so the existing sign visibility control and cleanup apply.
    bool MountDecor(UWorld* World,UMaterialInterface* Material,const VlampieDecor::FDecor& Decor)
    {
        AActor* Owner=World->SpawnActor<AActor>();
        if(!Owner) return false;
        Mount=Owner;
        auto* Mesh=NewMesh(Owner);
        if(!Mesh || !Owner->SetRootComponent(Mesh)) return false;
        Mesh->SetWorldLocation(FVector(867.,0.,698.)+Decor.Offset);
        Mesh->SetWorldScale3D(FVector(Decor.Scale));

        TArray<UProceduralMeshComponent*> Props;
        VlampieDecor::FMeshBudget PropBudget;
        for(const auto& Spec:Decor.Props)
        {
            auto* Prop=NewMesh(Owner);
            if(!Prop) return false;
            Prop->SetupAttachment(Mesh);
            // Props use absolute studio coordinates even if the sign is moved or resized.
            Prop->SetAbsolute(true,true,true);
            Prop->SetRelativeLocationAndRotation(Spec.Position,Spec.Rotation);
            Prop->SetRelativeScale3D(FVector(Spec.Scale));
            if(Spec.Slot)
            {
                const FString Filename=FString::Printf(TEXT("Prop%d.dlb"),Spec.Slot);
                if(!BuildDlb(Prop,Material,VlampieCustom::Path(*Filename),false,PropBudget)) return false;
            }
            else if(!VlampieDecor::BuildShape(Prop,Material,Spec)) return false;
            Props.Add(Prop);
        }
        const FString File=Decor.bCustomSign ? VlampieCustom::Path(TEXT("Sign.dlb")) :
            FPaths::ProjectContentDir()/TEXT("V14/Sign.dlb");
        VlampieDecor::FMeshBudget SignBudget;
        if(!BuildDlb(Mesh,Material,File,true,SignBudget)) return false;
        Mesh->RegisterComponent();
        if(!Mesh->IsRegistered()) return false;
        for(auto* Prop:Props)
        {
            Prop->RegisterComponent();
            if(!Prop->IsRegistered()) return false;
        }
        if(!CreatePanels(Owner,Mesh)) return false;
        SignColor=Decor.Color;
        Tune();
        return true;
    }
public:
    float Shot[9][4]={};
    void Tune()
    {
        FString Data;
        TArray<FString> Terms;
        if(FFileHelper::LoadFileToString(Data,*(FPaths::ProjectContentDir()/TEXT("V14/Studio.txt"))))
            Data.ParseIntoArrayWS(Terms);
        const auto Val=[&Terms](int32 K,float DefaultValue,float Lo,float Hi)->float
        {
            if(!Terms.IsValidIndex(K)|| !Terms[K].IsNumeric())return DefaultValue;
            const float X=FCString::Atof(*Terms[K]);
            return FMath::IsFinite(X)?FMath::Clamp(X,Lo,Hi):DefaultValue;
        };
        Fill=Val(0,1.17f,0.f,6.f);
        Intensity=Val(1,166.f,0.f,2500.f);
        Metallic=Val(2,.69f,0.f,1.f);
        Roughness=Val(3,.245f,.08f,.75f);
        for(int32 I=0;I<9;++I)
        {
            // Aim shift in Y and Z, camera shift along X, field-of-view multiplier.
            for(int32 K=0;K<3;++K) Shot[I][K]=Val(4+4*I+K,0.f,-500.f,500.f);
            Shot[I][3]=Val(7+4*I,1.f,.50f,2.f);
        }
        UE_LOG(LogTemp,Display,TEXT("V15 GOLD | fill %.3f, panels %.1f cd, metal %.3f, roughness %.3f | 3 softboxes"),Fill,Intensity,Metallic,Roughness);
        PreviousLevel=-1.f;
        LightLevel(1.f);
    }
    void LightLevel(float Amount)
    {
        if(FMath::Abs(PreviousLevel-Amount)<.00001f)return;
        PreviousLevel=Amount;
        for(int32 K=0;K<3;++K)
            if(Panels[K].IsValid()) Panels[K]->SetIntensity(Intensity*(K==1?.74f:1.f)*Amount);
        auto Gold=[this,Amount](int32 K,float G,float B,float Gain,float Edge)
        {
            if(!Metal[K].IsValid())return;
            auto* M=Metal[K].Get();
            const FLinearColor Hue=SignColor.IsSet()?SignColor.GetValue():FLinearColor(1.f,G,B);
            M->SetVectorParameterValue(TEXT("Tint"),Hue*Edge);
            M->SetVectorParameterValue(TEXT("Lamp"),Hue*(Gain*Fill*Amount));
            M->SetScalarParameterValue(TEXT("Metaal"),K==9 ? Metallic*.965f : Metallic);
            M->SetScalarParameterValue(TEXT("Ruw"),K==5 ? Roughness*.81f : Roughness);
        };
        // Preserve the darker recesses between bevel, star and opal bulbs.
        Gold(1,.63f,.19f,.51f,.97f);
        Gold(4,.47f,.09f,.16f,.48f);
        Gold(5,.716f,.298f,.93f,1.f);
        Gold(6,.686f,.237f,1.f,1.f);
        Gold(8,.44f,.083f,.26f,.58f);
        Gold(9,.754f,.351f,1.06f,1.f);
        Gold(10,.50f,.113f,.13f,.425f);
    }

    bool Init(UWorld* World,UMaterialInterface* Material)
    {
        Restore();
        if (!World || !Material) return false;
        UStaticMeshComponent* Old=nullptr;
        for (TActorIterator<AStaticMeshActor> It(World); It; ++It)
        {
            UStaticMeshComponent* C=It->GetStaticMeshComponent();
            if(C && C->GetStaticMesh() && C->GetStaticMesh()->GetName()==TEXT("SM_Studio_03_00")) {Old=C;break;}
        }
        if(!Old) return false;
        const auto Settings=VlampieCustom::ReadJson(TEXT("Decor.json"),16384);
        VlampieDecor::FDecor Decor;
        const bool bCustom=Settings.IsValid() && VlampieDecor::Parse(*Settings,Decor) &&
            MountDecor(World,Material,Decor);
        if(!bCustom)
        {
            if(Settings.IsValid())
            {
                UE_LOG(LogTemp,Warning,TEXT("VLAMPIE DECOR | invalid local decor, restoring packaged sign"));
                Restore();
            }
            if(!MountDecor(World,Material,VlampieDecor::FDecor{})) { Restore();return false; }
        }
        else
        {
            UE_LOG(LogTemp,Display,TEXT("VLAMPIE DECOR | custom sign %d | %d props"),int32(Decor.bCustomSign),Decor.Props.Num());
        }
        Prior=Old;
        bPriorVisible=Old->IsVisible();
        Old->SetVisibility(false);
        if(bCustom && Decor.bCustomSign)
        {
            UE_LOG(LogTemp,Display,TEXT("V14 SIGN ONLINE | custom sign | 8 circuits | SM_Studio_03_00 replaced"));
        }
        else
        {
            UE_LOG(LogTemp,Display,TEXT("V14 SIGN ONLINE | 96 bulbs | 8 circuits | SM_Studio_03_00 replaced"));
        }
        return true;
    }
    void PlatformVisible(bool Visible){if(Mount.IsValid())Mount->SetActorHiddenInGame(!Visible);}
    void SetMode(const FString& Name,float Clock)
    {
        using E=V14Bulbs::Mode;
        E Next=E::Auto;
        if (Name==TEXT("steady")) Next=E::Steady;
        else if (Name==TEXT("chase")) Next=E::Chase;
        else if (Name==TEXT("blink")) Next=E::Blink;
        else if (Name==TEXT("off")) Next=E::Off;
        else if (Name!=TEXT("auto")) return;
        if (Next==Mode) return;
        for(int32 I=0;I<8;++I) SwitchPower[I]=Last[I];
        SwitchTime=Clock;
        Mode=Next;
        UE_LOG(LogTemp,Display,TEXT("V14 SIGN MODE %s"),*Name);
    }
    // Keep film and legacy playback self-contained. The live score only takes
    // over in the game instance which calls StudioScore on every tick.
    bool bStudioScore=false, bCalmScore=false;
    V22Score::State Studio;
    void StudioScore(const V22Score::State& InScore,bool Calm)
    {
        Studio=InScore;bStudioScore=true;bCalmScore=Calm;
        LightLevel(InScore.Sign);
    }
    void Tick(float Clock,const FString& Kind,bool bCue,float Time,float Length,float Duration)
    {
        using E=V14Bulbs::Cue;
        // Clock switches from idle time to scene-local time. A manual fade
        // started at e.g. idle 32 s must not latch the next cue at zero.
        if(bStudioScore && (Clock<SwitchTime || bCalmScore)) SwitchTime=-10.f;
        const E Cue=!bCue ? E::Idle : Kind==TEXT("ball") ? E::Ball : Kind==TEXT("bingo") ? E::Bingo :
            Length>25.f ? E::Game : E::Idle;
        for (int32 I=0;I<8;++I)
        {
            if (!Bulbs[I].IsValid()) continue;
            const bool bAuto=Mode==V14Bulbs::Mode::Auto;
            const float Power=bStudioScore && bAuto ? V22Score::Bulb(Studio,I) :
                bCalmScore && Mode!=V14Bulbs::Mode::Off ? 5.f :
                V14Bulbs::Power(Mode,I,Clock,Cue,Time,Length,Time-10.f-Duration);
            const float Level=FMath::Lerp(SwitchPower[I],Power,V14Bulbs::Ease((Clock-SwitchTime)/.22f));
            if (FMath::Abs(Last[I]-Level)<.0001f) continue;
            Bulbs[I]->SetVectorParameterValue(TEXT("Lamp"),FLinearColor(2.40f*Level,1.32f*Level,.45f*Level));
            Last[I]=Level;
        }
    }
    void Restore()
    {
        if (Prior.IsValid()) Prior->SetVisibility(bPriorVisible);
        Prior.Reset();
        if (Mount.IsValid()) Mount->Destroy();
        Mount.Reset();
        SignColor.Reset();
        for (auto& Panel:Panels) Panel.Reset();
        for (auto& M:Metal) M.Reset();
        for (auto& B:Bulbs) B.Reset();
        Mode=V14Bulbs::Mode::Auto;
        SwitchTime=-10.f;
        bStudioScore=false;bCalmScore=false;
    }
};
