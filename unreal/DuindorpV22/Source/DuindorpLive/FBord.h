#pragma once

// Committed balls in draw order. Both shader and default V11 instance
// remain available. Restore the original material before using Sequencer.
#include "CoreMinimal.h"
#include "Engine/World.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "EngineUtils.h"
#include "Components/StaticMeshComponent.h"
#include "Materials/MaterialInterface.h"
#include "UObject/StrongObjectPtr.h"
#include "V22Wand.h"

class FBord
{
    TWeakObjectPtr<UStaticMeshComponent> Wall;
    TStrongObjectPtr<UMaterialInterface> Original;
    TArray<float> Previous;
    TArray<int32> Committed;
    int32 Slot = INDEX_NONE;
    float Age = 60.f;
    float Elapsed = 0.f;
    float Last = -1.f;
    float Celebration = -1.f;
    bool bParty = false;
    FV22Wand Decor;

public:
    bool Init(UWorld* World)
    {
        Restore();
        if (!World) return false;
        UMaterialInterface* MI=LoadObject<UMaterialInterface>(nullptr,
            TEXT("/Game/DuindorpLive/V13/MI_V13_ShowWall.MI_V13_ShowWall"));
        if (!MI)
        {
            UE_LOG(LogTemp,Error,TEXT("V13 wall material missing. Run install_board.py before PIE."));
            return false;
        }
        for (TActorIterator<AStaticMeshActor> It(World); It; ++It)
        {
            UStaticMeshComponent* C=It->GetStaticMeshComponent();
            if (!C || !C->GetStaticMesh() || C->GetStaticMesh()->GetName()!=TEXT("SM_Studio_00_00")) continue;
            for (int32 K=0; K<C->GetNumMaterials(); ++K)
            {
                UMaterialInterface* Old=C->GetMaterial(K);
                if (!Old || Old->GetName()!=TEXT("MI_V11_ShowWall")) continue;
                Original.Reset(Old);
                Slot=K;
                Wall=C;
                Previous=C->GetCustomPrimitiveData().Data;
                C->SetMaterial(K,MI);
                for (int32 I=0; I<22; ++I) C->SetCustomPrimitiveDataFloat(I,0.f);
                C->SetCustomPrimitiveDataFloat(20,Age);
                if(!Decor.Init(World))
                    UE_LOG(LogTemp,Error,TEXT("V22 assets unavailable. Number register remains active."));
                UE_LOG(LogTemp,Display,TEXT("V13 register active on SM_Studio_00_00, slot %d."),Slot);
                return true;
            }
        }
        UE_LOG(LogTemp,Error,TEXT("V13 register could not find the original wall instance."));
        return false;
    }

    // Reject invalid or duplicate draws atomically. An empty list resets the board.
    bool Set(const TArray<int32>& Balls,bool bAnimate=true)
    {
        UStaticMeshComponent* C=Wall.Get();
        if (!C || Balls.Num()>75) return false;
        if (Balls==Committed && bAnimate) return true;
        uint32 Rows[5]={};
        for (const int32 Ball : Balls)
        {
            if (Ball<1 || Ball>75) return false;
            const uint32 Bit=1u << ((Ball-1)%15);
            uint32& Row=Rows[(Ball-1)/15];
            if (Row&Bit) return false;
            Row|=Bit;
        }
        const bool bNew= !Balls.IsEmpty() && (Committed.IsEmpty() || Balls.Last()!=Committed.Last());
        Committed=Balls;
        for (int32 K=0; K<5; ++K)
        {
            C->SetCustomPrimitiveDataFloat(10+K,float(Rows[K]));
            C->SetCustomPrimitiveDataFloat(15+K,K<Balls.Num() ? float(Balls.Last(K)) : 0.f);
        }
        if (!bAnimate){Age=60.f;Celebration=-1.f;bParty=false;}
        else if (bNew) Age=0.f;
        else if (Balls.IsEmpty()) Age=60.f;
        C->SetCustomPrimitiveDataFloat(20,Age);
        return true;
    }

    // Seconds = absolute elapsed show or cue time, not DeltaSeconds.
    // Backward jumps count as a new cue without rewinding the daylight cycle.
    void Tick(float Seconds,float Party)
    {
        UStaticMeshComponent* C=Wall.Get();
        if (!C) return;
        const float Delta=Last<0.f ? 0.f : FMath::Max(0.f,Seconds-Last);
        Last=Seconds;
        Elapsed+=Delta;
        Age=FMath::Min(60.f,Age+Delta);
        const bool bNow=Party>.02f;
        if (bNow && !bParty) Celebration=0.f;
        else if (Celebration>=0.f) Celebration+=Delta;
        bParty=bNow;
        if (Celebration>9.6f) Celebration=-1.f;
        C->SetCustomPrimitiveDataFloat(4,Elapsed);
        C->SetCustomPrimitiveDataFloat(20,Age);
        C->SetCustomPrimitiveDataFloat(21,Celebration>=0.f ? 39.55f+Celebration : 0.f);
    }

    void Show22(const FString& Kind,float Time,float Length,const TSharedPtr<FJsonObject>& Cue,const FString& Winner,bool bOutage=false)
    {
        Decor.Tick(Kind,Time,Length,Cue,Winner,bOutage);
    }

    void Restore()
    {
        Decor.Restore();
        UStaticMeshComponent* C=Wall.Get();
        if (C && Original.Get() && Slot!=INDEX_NONE)
        {
            C->SetMaterial(Slot,Original.Get());
            for (int32 K=0; K<22; ++K)
                C->SetCustomPrimitiveDataFloat(K,Previous.IsValidIndex(K) ? Previous[K] : 0.f);
        }
        Wall.Reset();
        Original.Reset();
        Previous.Reset();
        Committed.Reset();
        Slot=INDEX_NONE;
        Age=60.f;
        Elapsed=0.f;
        Last=-1.f;
        Celebration=-1.f;
        bParty=false;
    }
};
