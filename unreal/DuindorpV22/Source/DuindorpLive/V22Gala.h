#pragma once
#include "CoreMinimal.h"
#include "Engine/World.h"
#include "Components/PointLightComponent.h"
#include "GameFramework/Actor.h"
#include "ProceduralMeshComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "V22Partituur.h"

// Four draw sections. All animation is calculated analytically in the studio's
// world frame. A paused or recovered frame has exactly the same particle state.
class FV22Gala
{
    struct FStream
    {
        TArray<FVector> P,N;
        int32 Used=0;
        bool bShown=false;
        void Allocate(UProceduralMeshComponent* C,int32 Index,int32 Count,UMaterialInterface* Material,FLinearColor Hue,float Light,float Metal)
        {
            P.Init(FVector::ZeroVector,Count*4);
            N.Init(FVector(-1.,0.,0.),Count*4);
            TArray<int32> Indices;
            Indices.Reserve(6*Count);
            for (int32 I=0;I<Count*4;I+=4)
            {
                Indices.Add(I); Indices.Add(I+1); Indices.Add(I+2);
                Indices.Add(I+2); Indices.Add(I+3); Indices.Add(I);
            }
            C->CreateMeshSection(Index,P,Indices,N,TArray<FVector2D>(),TArray<FColor>(),TArray<FProcMeshTangent>(),false);
            auto* MI=UMaterialInstanceDynamic::Create(Material,C);
            if(MI)
            {
                MI->SetVectorParameterValue(TEXT("Tint"),Hue);
                MI->SetVectorParameterValue(TEXT("Lamp"),Hue*Light);
                MI->SetScalarParameterValue(TEXT("Metaal"),Metal);
                MI->SetScalarParameterValue(TEXT("Ruw"),.23f);
                C->SetMaterial(Index,MI);
            }
            C->SetMeshSectionVisible(Index,false);
            Used=0;bShown=false;
        }
        void Quad(const FVector& Center,const FVector& A,const FVector& B)
        {
            if(Used+4>P.Num()) return;
            P[Used]=Center-A-B; P[Used+1]=Center+A-B;
            P[Used+2]=Center+A+B; P[Used+3]=Center-A+B;
            const FVector Normal=FVector::CrossProduct(B,A).GetSafeNormal();
            for(int32 I=0;I<4;++I) N[Used+I]=Normal;
            Used+=4;
        }
        void Submit(UProceduralMeshComponent* C,int32 Index)
        {
            if(Used>0)
            {
                for(int32 I=Used;I<P.Num();++I) P[I]=P[0];
                C->UpdateMeshSection(Index,P,N,TArray<FVector2D>(),TArray<FColor>(),TArray<FProcMeshTangent>());
            }
            if((Used>0)!=bShown)
            {
                bShown=Used>0;
                C->SetMeshSectionVisible(Index,bShown);
            }
            Used=0;
        }
    };
    TWeakObjectPtr<AActor> Mount;
    TWeakObjectPtr<UProceduralMeshComponent> Mesh;
    TWeakObjectPtr<UPointLightComponent> Halo;
    FStream Stars,Glints,Gold,Azure;
    static FVector BallCenter(float T)
    {
        const auto B=V22Score::Ball(T);
        return FVector(B.X,B.Y,B.Z);
    }
    void Flight(float T,float Gain)
    {
        if(auto* Glow=Halo.Get())
        {
            if(Gain>0.f)
            {
                Glow->SetWorldLocation(BallCenter(T-.18f));
                Glow->SetIntensity(6.6f*Gain);
            }
            Glow->SetVisibility(Gain>0.f);
        }
        if(Gain<=0.f)return;
        // Three braided gold strands follow the path of the actual ball.
        for(int32 Band=0;Band<3;++Band)
        {
            const auto Node=[&](float U)
            {
                const float Delay=U*.96f;
                const float A=Band*(V22Score::Tau/3.f)+18.f*Delay+T*3.1f;
                const float Radius=(Band?4.f:1.f)*(1.f+U);
                return BallCenter(T-Delay)+FVector(Radius*FMath::Cos(A),0.,Radius*FMath::Sin(A)-U*U*8.f);
            };
            FVector Start=Node(0.f);
            for(int32 J=1;J<=36;++J)
            {
                const float U=J/36.f;
                const FVector End=Node(U);
                const FVector Segment=End-Start;
                const FVector B(0.,-Segment.Z,Segment.Y);
                const float R=(Band?.43f:1.55f)*Gain*(1.025f-U);
                if(T-U*.96f>.48f)
                    Glints.Quad(.5*(Start+End),Segment*.54,B.GetSafeNormal()*R);
                Start=End;
            }
        }
        for(int32 I=0;I<86;++I)
        {
            const float Delay=FMath::Frac(.618034f*I+T*.97f);
            if(T-Delay<.5f) continue;
            const float Phase=3.63f*I;
            const float Radius=18.f*Delay;
            const FVector Drift(Radius*FMath::Sin(2.f*Phase),Radius*FMath::Cos(Phase),Radius*FMath::Sin(Phase)-32.f*Delay*Delay);
            const float Scale=(1.f-Delay)*Gain;
            Glints.Quad(BallCenter(T-Delay)+Drift,FVector(0.,Scale,0.),FVector(0.,0.,Scale*1.72f));
        }
    }
    void Ceiling(const V22Score::State& Cue)
    {
        for(int32 I=0;I<112;++I)
        {
            const float Side=I%2?1.f:-1.f;
            const float Y=630.f+FMath::Frac(I*.75487766f)*535.f;
            const float Z=575.f+FMath::Frac(I*.56984029f)*220.f;
            const float Pulse=.51f+.49f*FMath::Sin(I*1.77f+Cue.K*(1.2f+.21f*(I%7)));
            const float R=(.67f+.10f*(I%5)+2.3f*Pulse*Pulse*Pulse)*Cue.Stars;
            const FVector C(798.-.001*(Y-615.f)*(Y-615.f),Side*Y,Z);
            Stars.Quad(C,FVector(0.,R,0.),FVector(0.,0.,R*.90f));
            if(I%5==1)
            {
                Stars.Quad(C,FVector(0.,R*.22f,0.),FVector(0.,0.,R*3.4f));
                Stars.Quad(C,FVector(0.,R*2.7f,0.),FVector(0.,0.,R*.22f));
            }
        }
    }
    void Fountains(float T)
    {
        if(T<0.f || T>4.5f) return;
        for(int32 I=0;I<440;++I)
        {
            const float A=T-2.12f*FMath::Frac(.41421356f*I);
            if(A<0.f) continue;
            const double Side=I%2?1.:-1.;
            const FVector Start(-339.,Side*485.,58.);
            const FVector Vel(64.*FMath::Sin(I*2.3f),Side*(18.+62.*FMath::Cos(I*2.7f)),540.+350.*FMath::Frac(I*.381966f));
            const FVector Pos=Start+Vel*A-FVector(0.,0.,490.*A*A);
            if(Pos.Z<58.)continue;
            const float R=.38f+.52f*FMath::Frac(.618034f*I);
            const float Scale=R*(1.f-V22Score::Ramp(A,.52f,1.71f));
            Glints.Quad(Pos,FVector(0.,Scale,0.),(Vel-FVector(0.,0.,980.*A))*(.012f*Scale));
        }
        // Depth-separated fireworks in the wings. Leave the logo and the
        // centre lane clear even at the maximum radius.
        for(int32 Bloom=0;Bloom<4;++Bloom)
        {
            const float A=T-(.13f+Bloom*.76f);
            if(A<=0.f || A>=1.55f) continue;
            const double Side=Bloom%2?1.:-1.;
            const FVector C(650.,Side*(769.+62.*(Bloom/2)),542.+66.*(Bloom%3));
            const float Glow=1.f-V22Score::Ramp(A,.67f,1.55f);
            for(int32 I=0;I<70;++I)
            {
                const double Z=(I+.5)/35.-1.;
                const double XY=FMath::Sqrt(1.-Z*Z);
                const FVector Ray(XY*FMath::Cos(I*2.39996),XY*FMath::Sin(I*2.39996),Z);
                const auto Pos=[&](double U)
                {
                    return C+Ray*((1.-FMath::Exp(-2.44*U))*145.)-FVector(0.,0.,49.*U*U);
                };
                const FVector P=Pos(A),Q=Pos(FMath::Max(.0,double(A)-.106*Glow));
                const FVector F=Q-P;
                const FVector B=FVector(0.,-F.Z,F.Y).GetSafeNormal();
                Glints.Quad((P+Q)*.5,F*.51,B*(1.32f*Glow));
            }
        }
    }
    void Streamers(float T)
    {
        if(T<0.f||T>5.f)return;
        for(int32 I=0;I<300;++I)
        {
            const float Age=T-FMath::Frac(.559721f*I)*1.8f;
            if(Age<0.f) continue;
            const float V=FMath::Frac(.29347f*I);
            const float Side=I%2?1.f:-1.f;
            const float Drift=1.f-FMath::Exp(-1.3f*Age);
            const float Angle=I+Age*(6.f+V*3.f);
            const double Z=57.+(729.+V*338.)*Drift-252.*Age;
            if(Z<56.)continue;
            const FVector P(-170.+172.*FMath::Sin(2.2f*I)+19.*FMath::Cos(Angle),
                            Side*(450.-490.*FMath::Frac(.68233f*I)*Drift+14.*FMath::Sin(Angle)),Z);
            const FQuat Tilt=FRotator(Angle*32.,I*37.+Angle*60.,Angle*97.).Quaternion();
            (I%3?Gold:Azure).Quad(P,Tilt.RotateVector(FVector(0.,1.45f+V,0.)),Tilt.RotateVector(FVector(0.,0.,4.f+V*2.7f)));
        }
    }
public:
    bool Init(UWorld* W,UMaterialInterface* M)
    {
        AActor* Owner=W->SpawnActor<AActor>();
        if(!Owner) return false;
        Mount=Owner;
        auto* C=NewObject<UProceduralMeshComponent>(Owner);
        C->SetMobility(EComponentMobility::Movable);
        C->SetCastShadow(false);
        C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        C->SetCanEverAffectNavigation(false);
        Owner->SetRootComponent(C);
        Mesh=C;
        Stars.Allocate(C,0,164,M,FLinearColor(.91f,.86f,1.f),4.3f,.04f);
        Glints.Allocate(C,1,640,M,FLinearColor(1.f,.55f,.13f),9.2f,.09f);
        Gold.Allocate(C,2,200,M,FLinearColor(1.f,.68f,.19f),1.25f,.76f);
        Azure.Allocate(C,3,100,M,FLinearColor(.08f,.50f,1.f),1.05f,.65f);
        C->RegisterComponent();
        auto* Glow=NewObject<UPointLightComponent>(Owner);
        Glow->SetMobility(EComponentMobility::Movable);
        Glow->SetupAttachment(C);
        Glow->SetCastShadows(false);
        Glow->SetLightColor(FLinearColor(1.f,.49f,.11f));
        Glow->SetIntensityUnits(ELightUnits::Candelas);
        Glow->SetAttenuationRadius(129.f);Glow->SetIntensity(0.f);
        Glow->SetVisibility(false);Glow->RegisterComponent();Halo=Glow;
        return C->IsRegistered()&&Glow->IsRegistered();
    }
    void Tick(const V22Score::State& Cue)
    {
        auto* C=Mesh.Get();
        if(!C)return;
        Ceiling(Cue);Flight(Cue.Time,Cue.Trail);
        Fountains(Cue.Sparks);Streamers(Cue.Confetti);
        Stars.Submit(C,0);Glints.Submit(C,1);Gold.Submit(C,2);Azure.Submit(C,3);
    }
    void Restore()
    {
        if(Mount.IsValid()) Mount->Destroy();
        Mount.Reset();Mesh.Reset();Halo.Reset();
    }
};
