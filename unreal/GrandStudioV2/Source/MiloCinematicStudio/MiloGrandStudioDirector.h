#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "Engine/EngineTypes.h"
#include "MiloShowDirector.h"
#include "MiloGrandStudioDirector.generated.h"

class ACineCameraActor;
class ASpotLight;
class AStaticMeshActor;
class APlayerController;
class AMiloStudioLightRig;
class UStaticMeshComponent;

UENUM(BlueprintType)
enum class EMiloGuestRouteOutcome : uint8 { Idle, Running, Completed, Failed, Blocked, Cancelled };

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnMiloGrandDoorState, bool, bOpen);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnMiloGrandGuestRoute, bool, bCompleted);

/** Additive V2.0 regie: owns only explicitly registered Grand actors. */
UCLASS(Blueprintable)
class MILOCINEMATICSTUDIO_API AMiloGrandStudioDirector : public AActor
{
    GENERATED_BODY()

public:
    AMiloGrandStudioDirector();
    virtual void Tick(float DeltaSeconds) override;

    // Aligned arrays, world coordinates in Unreal centimetres and world rotations.
    // The combined static door mesh has its origin at the authored hinge.
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Grand|Door")
    TArray<TObjectPtr<AStaticMeshActor>> GuestDoorActors;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Grand|Door")
    TArray<FVector> GuestDoorClosedLocations;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Grand|Door")
    TArray<FVector> GuestDoorOpenLocations;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Grand|Door")
    TArray<FRotator> GuestDoorClosedRotations;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Grand|Door")
    TArray<FRotator> GuestDoorOpenRotations;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Grand|Door", meta=(ClampMin="1.5", ClampMax="8.0"))
    float DoorDurationSeconds = 3.2f;

    // Ordered backstage -> stage. Optional; a real guest is never auto-spawned.
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Grand|Guest")
    TArray<TObjectPtr<AActor>> GuestRouteWaypoints;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Grand|Guest")
    TArray<FVector> GuestRouteWorld;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Grand|Guest")
    TObjectPtr<AActor> GuestActor;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Grand|Guest")
    FName GuestCameraName = TEXT("GrandGuest");
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Grand|Camera")
    FName WideCameraName = TEXT("Wide");

    // New names only; rest poses come from the actual camera actors.
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Grand|Camera")
    TMap<FName,TObjectPtr<ACineCameraActor>> CameraActors;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Grand|Camera")
    TMap<FName,FVector> CameraEndLocations;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Grand|Camera")
    TMap<FName,FRotator> CameraEndRotations;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Grand|Camera")
    TMap<FName,float> CameraMoveDurations;

    // Optional, independent objects only. Never spin an assembled ceiling.
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Grand|Ceiling")
    TArray<TObjectPtr<AStaticMeshActor>> PlanetActors;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Grand|Ceiling")
    TArray<float> PlanetRotationDegreesPerSecond;

    // Base/yoke pan follows the real V18 ASpotLight yaw. The separate optic
    // actors are controlled by the existing V18 rig; do not also bind them here.
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Grand|Movingheads")
    TArray<TObjectPtr<AStaticMeshActor>> MovingYokeActors;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Grand|Movingheads")
    TArray<TObjectPtr<ASpotLight>> MovingYokeSpotActors;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Grand|Control")
    bool bEnableKeyboard = true;
    UPROPERTY(BlueprintReadOnly, Category="Milo|Grand|Door")
    float DoorOpenFraction = 0.0f;
    UPROPERTY(BlueprintReadOnly, Category="Milo|Grand|Door")
    bool bDoorOpen = false;
    UPROPERTY(BlueprintReadOnly, Category="Milo|Grand|Door")
    bool bDoorMoving = false;
    UPROPERTY(BlueprintReadOnly, Category="Milo|Grand|Door")
    bool bDoorBlocked = false;
    UPROPERTY(BlueprintReadOnly, Category="Milo|Grand|Guest")
    bool bGuestMoving = false;
    UPROPERTY(BlueprintReadOnly, Category="Milo|Grand|Guest")
    EMiloGuestRouteOutcome GuestRouteOutcome = EMiloGuestRouteOutcome::Idle;
    UPROPERTY(BlueprintReadOnly, Category="Milo|Grand|Guest")
    int32 GuestRouteSerial = 0;
    UPROPERTY(BlueprintReadOnly, Category="Milo|Grand|Guest")
    FString GuestRouteReason;
    UPROPERTY(BlueprintReadOnly, Category="Milo|Grand|Camera")
    FName ActiveGrandCamera = NAME_None;
    UPROPERTY(BlueprintAssignable, Category="Milo|Grand|Door")
    FOnMiloGrandDoorState OnGuestDoorSettled;
    UPROPERTY(BlueprintAssignable, Category="Milo|Grand|Guest")
    FOnMiloGrandGuestRoute OnGuestRouteFinished;

    UFUNCTION(BlueprintCallable, Category="Milo|Grand|Door")
    bool OpenGuestDoor();
    UFUNCTION(BlueprintCallable, Category="Milo|Grand|Door")
    bool CloseGuestDoor();
    UFUNCTION(BlueprintCallable, Category="Milo|Grand|Door")
    bool ToggleGuestDoor();
    UFUNCTION(BlueprintCallable, Category="Milo|Grand|Guest")
    bool SetGuestActor(AActor* Actor);
    UFUNCTION(BlueprintCallable, Category="Milo|Grand|Guest")
    bool MoveGuestActor(AActor* Actor, bool bEntering = true, float Speed = 110.0f);
    UFUNCTION(BlueprintCallable, Category="Milo|Grand|Guest")
    void StopGuestMovement();
    UFUNCTION(BlueprintCallable, Category="Milo|Grand|Guest")
    bool PlayGuestEntrance();
    UFUNCTION(BlueprintCallable, Category="Milo|Grand|Guest")
    bool PlayGuestExit();

    UFUNCTION(BlueprintCallable, Category="Milo|Grand|Camera")
    bool PlayCameraMove(FName CameraName, float DurationSeconds = 0.0f);
    UFUNCTION(BlueprintCallable, Category="Milo|Grand|Camera")
    void ResetCameraMove();
    UFUNCTION(BlueprintCallable, Category="Milo|Grand|Camera")
    void NextCameraMove();
    UFUNCTION(BlueprintPure, Category="Milo|Grand|Camera")
    bool IsCameraMoveActive() const { return bCameraMoving; }

protected:
    virtual void BeginPlay() override;
    virtual void EndPlay(const EEndPlayReason::Type EndPlayReason) override;

private:
    friend class UMiloPlatformStudioSubsystem;
    bool RestorePlatformDoor(bool bOpen);
    void StopPlatformVisualMotion();
    struct FDoor
    {
        TWeakObjectPtr<AStaticMeshActor> Actor;
        TWeakObjectPtr<UStaticMeshComponent> Mesh;
        FTransform Rest = FTransform::Identity;
        FTransform Closed = FTransform::Identity;
        FTransform Open = FTransform::Identity;
        FBox SwingBounds = FBox(ForceInit);
        ECollisionEnabled::Type RestCollision = ECollisionEnabled::NoCollision;
        ECollisionResponse RestPawnResponse = ECR_Ignore;
    };
    struct FSpin
    {
        TWeakObjectPtr<AStaticMeshActor> Actor;
        FQuat Rest = FQuat::Identity;
        float DegreesPerSecond = 0.0f;
        float Angle = 0.0f;
    };
    struct FYoke
    {
        TWeakObjectPtr<AStaticMeshActor> Actor;
        TWeakObjectPtr<ASpotLight> Spot;
        FRotator Rest = FRotator::ZeroRotator;
        float YawOffset = 0.0f;
    };
    TArray<FDoor> Doors;
    TArray<FSpin> Spins;
    TArray<FYoke> Yokes;
    TMap<FName,FTransform> CameraRestTransforms;
    TSet<FName> CameraKeysAdded;
    TArray<FName> CameraOrder;
    TArray<FVector> ActiveGuestPath;
    int32 GuestPoint = 0;
    float GuestSpeed = 110.0f;
    float GuestCurrentSpeed = 0.0f;
    float GuestLightRefresh = 0.0f;
    float DoorGoal = 0.0f;
    float BindRetry = 0.0f;
    float CameraClock = 0.0f;
    float CameraDuration = 8.0f;
    float CameraStartDelay = 0.0f;
    float CameraResetDelay = 0.0f;
    bool bCameraMoving = false;
    bool bShowPaused = false;
    bool bShowStopped = false;
    FTransform CameraMoveStart = FTransform::Identity;
    FTransform CameraMoveEnd = FTransform::Identity;

    UPROPERTY(Transient)
    TObjectPtr<AMiloShowDirector> Director;
    UPROPERTY(Transient)
    TObjectPtr<AMiloStudioLightRig> LightRig;
    UPROPERTY(Transient)
    TObjectPtr<APlayerController> InputOwner;

    void BindScene();
    void BindDirectors();
    void BindKeyboard();
    bool CanOperate() const;
    bool IsGuestEligible(AActor* Actor) const;
    bool CollectRoute(TArray<FVector>& OutPath) const;
    bool SwingClear() const;
    void SetDoorCollision(bool bBlocked);
    bool SetDoorGoal(float Goal);
    void ApplyDoorPose();
    void TickDoor(float Dt);
    void TickGuest(float Dt);
    void TickCameras(float Dt);
    void TickCeiling(float Dt);
    void TriggerGuestLight(float Seconds);
    void SwitchBackToWide();
    void RestoreOtherCameras();
    void KeyboardDoor();
    void KeyboardEntrance();
    void KeyboardExit();
    void KeyboardWide();
    UFUNCTION()
    void HandleCameraChanged(FName Camera);
    UFUNCTION()
    void HandleModeChanged(EMiloShowMode Mode);
};
