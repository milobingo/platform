#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "MiloShowDirector.h"
#include "MiloStudioLightRig.generated.h"

class ASpotLight;
class AStaticMeshActor;
class APlayerController;
class UMaterialInstanceDynamic;
class UMaterialInterface;
class UStaticMeshComponent;
class USpotLightComponent;

/**
 * Independent live light rig. Owns only explicitly bound MiloLiveSpot actors
 * (never legacy MiloShowSpot actors) and explicitly tagged emitter slots.
 * All imported light/mesh geometry remains in place; no actors spawned here.
 */
UCLASS(Blueprintable)
class MILOCINEMATICSTUDIO_API AMiloStudioLightRig : public AActor
{
    GENERATED_BODY()

public:
    AMiloStudioLightRig();
    virtual void Tick(float DeltaSeconds) override;

    // Parallel arrays. Optional arrays may be empty; matching entries by index.
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Rig|Spots")
    TArray<TObjectPtr<ASpotLight>> SpotActors;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Rig|Spots")
    TArray<FName> SpotGroups;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Rig|Spots")
    TArray<int32> SpotPaletteIndices;
    // Local Unreal centimetres, transformed by this rig actor to world space.
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Rig|Spots")
    TArray<FVector> SpotTargetsLocal;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Rig|Spots")
    TArray<FVector> SpotPerformanceTargetsLocal;
    // Absolute allowed peak intensity; imported spot components use lumens.
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Rig|Spots")
    TArray<float> SpotPeakLumens;
    // Optional separately pivoted optical head matching each spot. Never rotate
    // a merged mesh, fixture mount, lens rack, or the head of a legacy spot.
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Rig|Spots")
    TArray<TObjectPtr<AStaticMeshActor>> SpotHeadActors;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Rig|Emitters")
    TArray<TObjectPtr<AStaticMeshActor>> EmissiveActors;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Rig|Emitters")
    TArray<int32> EmissiveSlots;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Rig|Emitters")
    TArray<FName> EmissiveGroups;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Rig|Emitters")
    TArray<int32> EmissivePaletteIndices;

    // Used as multipliers of authored emission, not replacements for base
    // colour/emission textures. The material defaults should be white and 1.
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Rig|Emitters")
    FName EmissiveColorParameter = TEXT("MiloLightColor");
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Rig|Emitters")
    FName EmissiveIntensityParameter = TEXT("MiloLightIntensity");

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Rig|Control")
    bool bAutoCues = true;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Rig|Control")
    bool bEnableKeyboard = true;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Rig|Control")
    FName InitialCue = TEXT("WarmIdle");
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Rig|Performance", meta=(ClampMin="1", ClampMax="64"))
    int32 MaxControlledSpots = 64;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Rig|Performance", meta=(ClampMin="0", ClampMax="64"))
    int32 MaxActiveSpots = 24;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Rig|Control", meta=(ClampMin="0.0", ClampMax="1.0"))
    float MasterLevel = 1.0f;

    UPROPERTY(BlueprintReadOnly, Category="Milo|Rig|Control")
    FName ActiveCue = TEXT("WarmIdle");
    UPROPERTY(BlueprintReadOnly, Category="Milo|Rig|Control")
    int32 BoundSpotCount = 0;
    UPROPERTY(BlueprintReadOnly, Category="Milo|Rig|Control")
    int32 BoundEmitterCount = 0;

    // Valid names (case-insensitive): WarmIdle, Opening, Draw, Guest, Bingo, Finale.
    UFUNCTION(BlueprintCallable, Category="Milo|Rig|Control")
    void SetCue(FName CueName);
    // Smooth bounded temporary cue. Return to the persistent cue on expiry.
    UFUNCTION(BlueprintCallable, Category="Milo|Rig|Control")
    void TriggerCue(FName CueName, float DurationSeconds = 3.8f);
    UFUNCTION(BlueprintCallable, Category="Milo|Rig|Control")
    void SetAuto(bool bEnabled);
    // One slow rise-and-fall accent; no repetitive flashes or strobes.
    UFUNCTION(BlueprintCallable, Category="Milo|Rig|Control")
    void Pulse(float DurationSeconds = 3.0f);
    UFUNCTION(BlueprintCallable, Category="Milo|Rig|Control")
    void NextCue();
    UFUNCTION(BlueprintCallable, Category="Milo|Rig|Control")
    void ToggleAuto();
    UFUNCTION(BlueprintCallable, Category="Milo|Rig|Control")
    void KeyboardPulse();

protected:
    virtual void BeginPlay() override;
    virtual void EndPlay(const EEndPlayReason::Type EndPlayReason) override;

private:
    struct FBoundSpot
    {
        TWeakObjectPtr<ASpotLight> Actor;
        TWeakObjectPtr<AStaticMeshActor> HeadActor;
        TWeakObjectPtr<USpotLightComponent> Component;
        FVector IdleTargetLocal = FVector::ZeroVector;
        FVector PerformanceTargetLocal = FVector::ZeroVector;
        FQuat RestRotation = FQuat::Identity;
        FQuat HeadRelativeRotation = FQuat::Identity;
        FQuat HeadRestRotation = FQuat::Identity;
        FLinearColor RestColor = FLinearColor::White;
        FLinearColor CurrentColor = FLinearColor::White;
        float RestIntensity = 0.0f;
        float PeakIntensity = 0.0f;
        float CurrentIntensity = 0.0f;
        float RestInnerCone = 12.0f;
        float RestOuterCone = 20.0f;
        float CurrentInnerCone = 12.0f;
        float CurrentOuterCone = 20.0f;
        float PhaseOffset = 0.0f;
        FName Group = TEXT("Stage");
        int32 PaletteIndex = 0;
        bool bOriginallyCastShadow = false;
        bool bPriorityAccent = false;
        bool bOriginallyUseTemperature = false;
    };

    struct FBoundEmitter
    {
        TWeakObjectPtr<UStaticMeshComponent> Component;
        TWeakObjectPtr<UMaterialInterface> PreviousMaterial;
        TWeakObjectPtr<UMaterialInstanceDynamic> MID;
        FLinearColor RestColor = FLinearColor::White;
        FLinearColor CurrentColor = FLinearColor::White;
        float RestLevel = 1.0f;
        float CurrentLevel = 1.0f;
        float PhaseOffset = 0.0f;
        FName Group = TEXT("Arches");
        int32 PaletteIndex = 0;
        int32 Slot = INDEX_NONE;
    };

    TArray<FBoundSpot> BoundSpots;
    TArray<FBoundEmitter> BoundEmitters;
    // Keep MID lifetimes explicit even if a component is removed/reconfigured.
    UPROPERTY(Transient)
    TArray<TObjectPtr<UMaterialInstanceDynamic>> RuntimeMaterials;
    UPROPERTY(Transient)
    TObjectPtr<AMiloShowDirector> BoundDirector;
    UPROPERTY(Transient)
    TObjectPtr<APlayerController> InputOwner;

    FName PersistentCue = TEXT("WarmIdle");
    float TimeInCue = 0.0f;
    float TemporaryRemaining = 0.0f;
    float PulseRemaining = 0.0f;
    float PulseDuration = 3.0f;
    float BindRetryRemaining = 0.0f;
    bool bDirectorPaused = false;

    void BindFixtures();
    void BindShowDirector();
    void BindKeyboard();
    void ApplyLighting(float DeltaSeconds);
    void RestoreFixtureBaselines();
    void SwitchCue(FName CueName);
    static FName CanonicalCue(FName CueName);

    UFUNCTION()
    void OnDirectorCue(FName Cue);
    UFUNCTION()
    void OnDirectorDraw(int32 Number, int32 Round);
    UFUNCTION()
    void OnDirectorMode(EMiloShowMode Mode);
};
