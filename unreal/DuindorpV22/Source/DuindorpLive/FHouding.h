#pragma once

// Duindorp Live V22. World-space deformation of the original host and crowd.
// The map and old promo sequences are never modified.
#include "CoreMinimal.h"
#include "Dom/JsonObject.h"
#include "Dom/JsonValue.h"
#include "Misc/PackageName.h"
#include "V22Acting.h"
#include "Engine/World.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "EngineUtils.h"
#include "Components/StaticMeshComponent.h"
#include "Materials/MaterialInterface.h"
#include "UObject/StrongObjectPtr.h"

class FHouding
{
    struct FDeel
    {
        TWeakObjectPtr<UStaticMeshComponent> Mesh;
        FVector Start = FVector::ZeroVector;
        EComponentMobility::Type Mobility = EComponentMobility::Movable;
        TArray<TStrongObjectPtr<UMaterialInterface>> OldMaterials;
        TArray<float> OldPose;
        bool bHost = false;
        bool bCrowd = false;
        float OriginalBounds = 1.f;
    };
    TArray<FDeel> Delen;
    bool bReady = false;
    bool bRich = false;
    bool bLive = false;
    V22Acting::Mouth Mouth;
    V22Acting::Scene Kind = V22Acting::Scene::Idle;
    float LocalTime = 0.f, Span = 0.f, CameraYaw = 0.f;

    // Seek-safe sampling of sparse or per-frame visemes. A missing track
    // really is silence. Never infer speech from the music or the guest mic.
    static V22Acting::Mouth ReadMouth(const TSharedPtr<FJsonObject>& Meta, float At)
    {
        const TArray<TSharedPtr<FJsonValue>>* Rows = nullptr;
        if (!Meta || !Meta->TryGetArrayField(TEXT("visemes"), Rows) || !Rows || Rows->IsEmpty()) return {};
        auto Read=[Rows](int32 Index,int32 Channel,float Default) -> float
        {
            if (!Rows->IsValidIndex(Index)) return Default;
            const auto& J = (*Rows)[Index];
            const TArray<TSharedPtr<FJsonValue>>* Data = nullptr;
            double Result = 0.;
            if (!J || !J->TryGetArray(Data) || !Data || !Data->IsValidIndex(Channel)) return Default;
            const auto& Cell = (*Data)[Channel];
            return Cell && Cell->TryGetNumber(Result) && FMath::IsFinite(Result) ? static_cast<float>(Result) : Default;
        };
        int32 Lo = 0, Hi = Rows->Num()-1;
        if (At < Read(Lo,0,1.e9f) || At > Read(Hi,0,-1.e9f)+.034f) return {};
        while (Hi-Lo > 1)
        {
            const int32 Mid = Lo + (Hi-Lo)/2;
            if (Read(Mid,0,1.e9f) > At) Hi = Mid;
            else Lo = Mid;
        }
        const float A = Read(Lo,0,0.f), B = Read(Hi,0,A);
        const float Alpha = B>A ? FMath::Clamp((At-A)/(B-A),0.f,1.f) : 0.f;
        auto Get=[&](int32 I) -> float {
            // No talking across long editorial gaps in a sparse soundtrack.
            if (B-A>.085f) return FMath::Clamp((At-A<.034f ? Read(Lo,I,0.f) : 0.f)
                +(B-At<.034f ? Read(Hi,I,0.f) : 0.f),0.f,1.f);
            return FMath::Clamp(FMath::Lerp(Read(Lo,I,0.f),Read(Hi,I,0.f),Alpha),0.f,1.f);
        };
        return {Get(1),Get(2),Get(3),Get(4),Get(5)};
    }

    static float Smooth(float X)
    {
        X = FMath::Clamp(X,0.f,1.f);
        return X*X*(3.f-2.f*X);
    }

public:
    void Cue(const FString& Key, float At, float Length, const TSharedPtr<FJsonObject>& Meta, float CamYaw=0.f)
    {
        using E = V22Acting::Scene;
        bLive = true;
        LocalTime = At;
        Span = Length;
        CameraYaw = FMath::Clamp(CamYaw,-1.f,1.f);
        Mouth = ReadMouth(Meta,At);
        if (Key.IsEmpty() || Key == TEXT("idle")) Kind=E::Idle;
        else if (Key == TEXT("opening")) Kind=E::Opening;
        else if (Key == TEXT("ball")) Kind=E::Ball;
        else if (Key == TEXT("control")) Kind=E::Review;
        else if (Key == TEXT("false")) Kind=E::Rejected;
        else if (Key == TEXT("bingo")) Kind=E::Bingo;
        else if (Key == TEXT("beach")) Kind=E::Beach;
        else if (Key == TEXT("prize")) Kind=E::Prize;
        else if (Key == TEXT("caller")) Kind=E::Guest;
        else if (Key == TEXT("gallery")) Kind=E::Gallery;
        else if (Key == TEXT("intro")) Kind=E::Intro;
        else if (Key == TEXT("hold")) Kind=E::Hold;
        else if (Key == TEXT("finale")) Kind=E::Finale;
        else if (Key == TEXT("wait")) Kind=E::Wait;
        else Kind=E::Game;
    }

    bool Init(UWorld* World)
    {
        Restore();
        if (!World) return false;
        int32 Hosts = 0, Desks = 0, Medals = 0, Tribunes = 0;
        bRich = FPackageName::DoesPackageExist(TEXT("/Game/DuindorpLive/V22Presenter/M_V22_Audience"));
        if (!bRich) UE_LOG(LogTemp,Warning,TEXT("V22: using seated V11 audience and V13 jaw. Run nativehost/install_reactions.py for standing and lip controls."));
        for (TActorIterator<AStaticMeshActor> It(World); It; ++It)
        {
            UStaticMeshComponent* C = It->GetStaticMeshComponent();
            if (!C || !C->GetStaticMesh()) continue;
            const FString MeshName = C->GetStaticMesh()->GetName();
            const bool bHost = MeshName == TEXT("SM_Studio_25_00") || MeshName == TEXT("SM_Studio_25_01");
            const bool bDesk = MeshName == TEXT("SM_V7SterDesk");
            const bool bMedal = MeshName.StartsWith(TEXT("SM_V11_Medal"));
            const bool bCrowd = MeshName == TEXT("SM_V11_Tribune");
            if (!bHost && !bDesk && !bMedal && !bCrowd) continue;
            FDeel& D = Delen.AddDefaulted_GetRef();
            D.Mesh = C;
            D.Start = C->GetComponentLocation();
            D.Mobility = C->Mobility;
            D.bHost = bHost;
            D.bCrowd = bCrowd;
            if (bCrowd || bHost)
            {
                D.OriginalBounds = C->BoundsScale;
                C->SetBoundsScale(FMath::Max(D.OriginalBounds,bCrowd ? 1.16f : 1.48f));
            }
            if (D.Mobility != EComponentMobility::Movable) C->SetMobility(EComponentMobility::Movable);
            if (bDesk) ++Desks;
            if (bMedal) ++Medals;
            if (bCrowd)
            {
                ++Tribunes;
                D.OldPose = C->GetCustomPrimitiveData().Data;
                if (bRich)
                {
                    UMaterialInterface* Original = C->GetMaterial(0);
                    UMaterialInterface* Live = LoadObject<UMaterialInterface>(nullptr,
                        TEXT("/Game/DuindorpLive/V22Presenter/M_V22_Audience.M_V22_Audience"));
                    if (!Original || !Live) { Restore(); return false; }
                    D.OldMaterials.Emplace(Original);
                    C->SetMaterial(0,Live);
                }
                continue;
            }
            if (!bHost) continue;
            ++Hosts;
            D.OldPose = C->GetCustomPrimitiveData().Data;
            for (int32 Slot = 0; Slot < C->GetNumMaterials(); ++Slot)
            {
                UMaterialInterface* Old = C->GetMaterial(Slot);
                if (!Old) { Restore(); return false; }
                D.OldMaterials.Emplace(Old);
                const FString Id = Old->GetName();
                const FString Path = FString::Printf(TEXT("/Game/DuindorpLive/%s/%s.%s"),bRich ? TEXT("V22Presenter") : TEXT("V13Presenter"),*Id,*Id);
                UMaterialInterface* New = LoadObject<UMaterialInterface>(nullptr,*Path);
                if (!New)
                {
                    UE_LOG(LogTemp,Error,TEXT("V22 host material missing. Run install.py before PIE. %s"),*Path);
                    Restore();
                    return false;
                }
                C->SetMaterial(Slot,New);
            }
        }
        bReady = Hosts == 2 && Desks == 1 && Medals >= 5 && Tribunes == 1;
        UE_LOG(LogTemp,Display,TEXT("V22 ACTORS: %d tribune mesh, 150 guests per source mesh, rig=%s"),Tribunes,bRich?TEXT("V22"):TEXT("V13 compatibility"));
        UE_LOG(LogTemp,Display,TEXT("V13 presenter bindings: %d body meshes, %d desk, %d medal parts"),Hosts,Desks,Medals);
        if (!bReady) Restore();
        return bReady;
    }

    // Walk is progress along the same route in both directions. Set bReturning
    // when it decreases. Lift lowers desk and medal before Vlampie sets off.
    void Pose(float Time, float Walk, float Party, float Talk, float Look, bool bReturning, float Lift,const V22Acting::Response* Manual=nullptr,bool bExpression=false)
    {
        if (!bReady) return;
        // Accelerate the body through the initial pivot, decelerate into the
        // final stop. Mirror the same arc on the way back.
        const float W0 = FMath::Clamp(Walk,0.f,1.f);
        const float Ramp=.071f;
        const float W = (W0<Ramp ? .5f*W0*W0/Ramp : W0>1.f-Ramp ?
            1.f-Ramp-.5f*(1.f-W0)*(1.f-W0)/Ramp : W0-.5f*Ramp)/(1.f-Ramp);
        const float P = FMath::Clamp(Party,0.f,1.f);
        const float T = FMath::Clamp(Talk,0.f,1.f);
        const float L = FMath::Clamp(Look,0.f,1.f);
        const float Gain = Smooth(W0/.076f)*Smooth((1.f-W0)/.076f);
        const float AtGame = Smooth((W-.90f)*10.f);
        const float Eyes = AtGame*L;
        const float Steps = (bReturning ? 1.f-W : W)*7.f;
        const float Swing = Gain*FMath::Sin(2.f*PI*Steps);
        // Inverse arc length for the 649.64 cm cubic. The static lectern
        // is recessed first. Route passes between drum and game on the left.
        static constexpr float Arc[] = {0.f,.04983f,.10590f,.16953f,.24146f,.32030f,
            .40154f,.48019f,.55374f,.62192f,.68535f,.74476f,.80080f,.85400f,.90474f,.95333f,1.f};
        const int32 Index = FMath::Min(15,FMath::FloorToInt(W*16.f));
        const float U = FMath::Lerp(Arc[Index],Arc[Index+1],16.f*W-Index);
        const float V = 1.f-U;
        const float DX = (-24.f*V*V-585.f*V*U-483.f*U*U)*U;
        const float DY = (-861.f*V*V-738.f*V*U-313.f*U*U)*U;
        const float Angle = FMath::Atan2(287.f*V*V-82.f*V*U+67.f*U*U,
                                         8.f*V*V+374.f*V*U+288.f*U*U);
        const float StageYaw = FMath::Lerp(-.29f*AtGame-.23f*Eyes,Angle-(bReturning ? PI : 0.f),Gain);
        const auto Feet=V22Acting::Support({DX,DY,StageYaw},bReturning,Steps,Gain,Arc);
        auto R=V22Acting::Sample(Kind,LocalTime,Span,CameraYaw,Mouth,P);
        if(Manual){R.Wave=FMath::Max(R.Wave,Manual->Wave);R.Offer=FMath::Max(R.Offer,Manual->Offer);R.Listen=FMath::Max(R.Listen,Manual->Listen);R.Nod=FMath::Max(R.Nod,Manual->Nod);R.Applause=FMath::Max(R.Applause,Manual->Applause);R.Stand=FMath::Max(R.Stand,Manual->Stand);if(bExpression){R.Smile=.55f*R.Smile+.45f*Manual->Smile;R.Brow=FMath::Max(R.Brow,Manual->Brow);}}
        const float Gesture=R.Offer*(1.f-Gain);
        const float Wave=R.Wave*(1.f-Gain);
        const float A = Time*1.73f, B = Time*2.71f;
        const float S = FMath::Sin(A), Q = FMath::Sin(B);
        const float Beat = FMath::Sin(10.73f*Time);
        const float Rest1=V22Acting::Window(FMath::Fmod(Time,17.4f),1.2f,6.65f,1.31f);
        const float Rest2=V22Acting::Window(FMath::Fmod(Time,17.4f),9.24f,15.77f,1.63f);
        const float Shift=Rest1-Rest2;
        const float BlinkPhase = FMath::Fmod(Time+.41f+.11f*S,10.44f);
        const float Blink = FMath::Max(V22Acting::Bump(BlinkPhase,1.61f,.091f),
            FMath::Max(V22Acting::Bump(BlinkPhase,5.77f,.078f),
                       V22Acting::Bump(BlinkPhase,8.52f,.081f)));
        const float Word = bLive ? R.Jaw : T*(.53f+.29f*FMath::Sin(22.f*Time)+.18f*FMath::Sin(13.45f*Time));
        const float Desk = 1.f-Smooth(Lift*3.1f);
        const float Gaze = R.Head*(1.f-Gain);
        const float Raise = P*(1.f-Gain);
        const float ActiveArm = FMath::Max(Wave,Raise);
        // Channels 0..21 of the original actor, 22..26 gait, 27..30 lips.
        // 31..35 planted feet and hip height. Fixed upper teeth and neutral jaw during pauses are deliberate.
        const float Channels[] = {
            -20.f*Eyes + 3.1f*Swing + 1.48f*S - 25.6f*Gaze + 2.4f*Shift,
            -5.f-17.f*Eyes+1.67f*Q+11.7f*R.Pitch-5.8f*R.Nod,
            1.f+2.25f*Eyes+1.16f*S-1.42f*Word+4.4f*R.Listen, -3.f+1.5f*Q-10.1f*R.Body*(1.f-Gain),
            -2.4f*Gain-.7f*Word-2.f*R.Listen, .64f*S-1.7f*Swing+1.05f*Shift,
            Raise*(1.f+1.06f*Q), .38f*S+.061f*Beat,
            -3.2f*Eyes+.75f*Q-(12.f*R.Eyes-5.6f*Gaze)*(1.f-Gain),
            1.4f*Eyes+.56f*Word+4.8f*R.Pitch, Blink,
            FMath::Clamp(R.Smile+.065f*Q+.19f*Raise,0.f,1.f),
            bLive ? 1.31f*Word : .12f+Word+.28f*P, .38f*Raise+R.Brow-.23f*Blink+.076f*S,
            -6.f-29.f*Gain+12.f*Eyes+2.6f*Q+15.f*Raise+6.f*Wave+6.f*Gesture+2.f*Shift,
            6.f+10.f*Eyes+2.88f*S+9.f*Raise+16.f*Wave+10.f*Gesture,
            7.f+8.f*Eyes+12.f*Swing+17.f*Gesture, 2.6f*Q+ActiveArm*13.f*Beat+6.6f*Gesture,
            7.f+3.46f*S+31.f*Raise-5.f*Gain+Desk*(4.f+3.f*Rest2),
            7.f+16.f*Raise+2.33f*Q+Desk*7.f, 6.f-10.f*Swing+7.f*Desk+6.f*R.Listen, 3.f*S+8.f*Raise,
            DX,DY,StageYaw,Steps,Gain,Mouth.Round,Mouth.Wide,Mouth.Seal,Mouth.Teeth,
            Feet.X[0],Feet.Y[0],Feet.X[1],Feet.Y[1],Feet.Sink
        };
        static_assert(UE_ARRAY_COUNT(Channels) == 36,"Check V22 CPD indices");
        const float Down = 172.f*FMath::Clamp(Lift,0.f,1.f);
        for (const FDeel& D : Delen)
        {
            UStaticMeshComponent* C = D.Mesh.Get();
            if (!C) continue;
            if (D.bCrowd)
            {
                if (bRich)
                {
                    C->SetCustomPrimitiveDataFloat(0,Time);
                    C->SetCustomPrimitiveDataFloat(1,R.Applause);
                    C->SetCustomPrimitiveDataFloat(2,R.Stand);
                    C->SetCustomPrimitiveDataFloat(3,R.Focus);
                    C->SetCustomPrimitiveDataFloat(4,R.Listen);
                }
                else
                {
                    // Safe intervals of the legacy material, never run through
                    // its baked 50-second choreography while the show is idle.
                    const float Loop = FMath::Fmod(Time,8.f);
                    const float Rest = Loop<4.f ? Loop : 8.f-Loop;
                    const float Burst = FMath::Fmod(Time,4.f);
                    const float Cheer = Burst<2.f ? Burst : 4.f-Burst;
                    C->SetCustomPrimitiveDataFloat(0,R.Applause>.23f ? 22.9f+.87f*Cheer : Rest);
                }
                continue;
            }
            C->SetWorldLocation(D.Start+(D.bHost ? FVector(DX,DY,0.) : FVector(0.,0.,-Down)),
                               false,nullptr,ETeleportType::TeleportPhysics);
            if (D.bHost)
                for (int32 K=0; K<(bRich?36:27); ++K) C->SetCustomPrimitiveDataFloat(K,Channels[K]);
        }
    }

    // Read the values actually installed on the bound host material components.
    // This is actor/material application evidence, never a rendered-pixel ACK.
    TSharedPtr<FJsonObject> PlatformMouthReceiptV51() const
    {
        auto R=MakeShared<FJsonObject>();int32 Components=0;float Min=2.f,Max=-1.f;
        for(const auto& D:Delen)if(D.bHost)if(const auto* C=D.Mesh.Get())
        {
            const auto& Data=C->GetCustomPrimitiveData().Data;
            if(Data.IsValidIndex(12)){const float Jaw=Data[12];Min=FMath::Min(Min,Jaw);Max=FMath::Max(Max,Jaw);++Components;}
        }
        R->SetBoolField(TEXT("actorBound"),bReady&&Components>0);R->SetNumberField(TEXT("appliedComponents"),Components);
        R->SetNumberField(TEXT("jawMinimum"),Components?Min:0.f);R->SetNumberField(TEXT("jawMaximum"),Components?Max:0.f);
        R->SetBoolField(TEXT("speakingApplied"),Components>0&&Max>.001f);R->SetNumberField(TEXT("mouthApplied"),Components?FMath::Clamp(Max/1.31f,0.f,1.f):0.f);
        R->SetStringField(TEXT("audioOwner"),TEXT("existing-output"));R->SetBoolField(TEXT("displayConfirmed"),false);return R;
    }

    void Restore()
    {
        bReady = false;
        for (const FDeel& D : Delen)
        {
            UStaticMeshComponent* C = D.Mesh.Get();
            if (!C) continue;
            C->SetWorldLocation(D.Start,false,nullptr,ETeleportType::TeleportPhysics);
            for (int32 K = 0; K < D.OldMaterials.Num(); ++K) C->SetMaterial(K,D.OldMaterials[K].Get());
            if (D.bHost || D.bCrowd)
            {
                C->SetBoundsScale(D.OriginalBounds);
                const int32 NumChannels = D.bHost ? (bRich?36:27) : (bRich?5:1);
                for (int32 K = 0; K<NumChannels; ++K)
                    C->SetCustomPrimitiveDataFloat(K,D.OldPose.IsValidIndex(K) ? D.OldPose[K] : 0.f);
            }
            if (D.Mobility != EComponentMobility::Movable) C->SetMobility(D.Mobility);
        }
        Delen.Reset();
        bLive=false; Mouth={}; Kind=V22Acting::Scene::Idle; LocalTime=Span=CameraYaw=0.f;
    }
};
