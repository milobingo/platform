#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "MiloShowDirector.generated.h"

class ACineCameraActor;
class ASkeletalMeshActor;
class AStaticMeshActor;
class UAnimSequence;
class UCanvas;
class UCanvasRenderTarget2D;
class UMaterialInstanceDynamic;
class ALight;
class ASpotLight;
class ULightComponent;

UENUM(BlueprintType)
enum class EMiloShowMode : uint8 { Rehearsal, Live, Paused, Stopped };

UENUM(BlueprintType)
enum class EMiloLightShowPreset : uint8
{
    WarmIdle UMETA(DisplayName="Warm idle"),
    Magic UMETA(DisplayName="Magic violet/cyan"),
    Party UMETA(DisplayName="Party magenta/blue/amber"),
    Finale UMETA(DisplayName="Finale multicolor")
};

DECLARE_DYNAMIC_MULTICAST_DELEGATE_TwoParams(FOnMiloNumber, int32, Number, int32, Round);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnMiloAction, FName, Action);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnMiloCue, FName, Cue);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnMiloCamera, FName, Camera);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnMiloMode, EMiloShowMode, Mode);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnMiloTheme, FName, Theme);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_TwoParams(FOnMiloLightShowChanged, EMiloLightShowPreset, Preset, bool, bChoreography);

UCLASS(Blueprintable)
class MILOCINEMATICSTUDIO_API AMiloShowDirector : public AActor
{
    GENERATED_BODY()
public:
    AMiloShowDirector();
    virtual void Tick(float DeltaSeconds) override;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Scene")
    TObjectPtr<ASkeletalMeshActor> MiloActor;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Scene")
    TObjectPtr<AStaticMeshActor> CageActor;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Scene")
    TObjectPtr<AStaticMeshActor> BallsActor;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Scene")
    TObjectPtr<AStaticMeshActor> BoardActor;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Scene")
    TObjectPtr<AStaticMeshActor> DeskActor;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Scene")
    TObjectPtr<AStaticMeshActor> DeskBoardActor;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Props")
    TObjectPtr<AStaticMeshActor> HatActor;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Props")
    TObjectPtr<AStaticMeshActor> WandActor;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Bingo")
    bool bCircularBoard = true;
    UPROPERTY(BlueprintReadOnly, Category="Milo|Scene")
    bool bDeskVisible = true;
    UPROPERTY(BlueprintReadOnly, Category="Milo|Props")
    bool bMagicPropsAttached = false;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Scene")
    TMap<FName,TObjectPtr<ACineCameraActor>> Cameras;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Scene")
    TMap<FName,TObjectPtr<UAnimSequence>> Animations;
    // The import script populates this from MotionLibrary.json rather than a fixed catalogue.
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Animation")
    TArray<FName> LoopingActions;

    // Stage movement is expressed in Unreal world centimetres and bounded to the stage disk.
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Movement")
    FVector StageOrigin = FVector::ZeroVector;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Movement", meta=(ClampMin="20.0"))
    float StageMovementRadius = 247.0f;
    // Calibrated from the Blender -Y front direction by the editor importer.
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Movement")
    float MiloModelForwardYaw = 90.0f;
    UPROPERTY(BlueprintReadOnly, Category="Milo|Movement")
    bool bMiloMoving = false;
    UPROPERTY(BlueprintReadOnly, Category="Milo|Movement")
    FVector MiloMovementDestination = FVector::ZeroVector;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Show")
    bool bAutoDirector = false;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Show")
    bool bShowOverlay = true;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Show", meta=(ClampMin="4",ClampMax="30"))
    float AutoCameraSeconds = 8.0f;

    UPROPERTY(BlueprintReadOnly, Category="Milo|Show")
    EMiloShowMode Mode = EMiloShowMode::Rehearsal;
    UPROPERTY(BlueprintReadOnly, Category="Milo|Bingo")
    int32 CurrentRound = 1;
    UPROPERTY(BlueprintReadOnly, Category="Milo|Bingo")
    int32 CurrentNumber = 0;
    UPROPERTY(BlueprintReadOnly, Category="Milo|Bingo")
    TArray<int32> DrawnNumbers;
    UPROPERTY(BlueprintReadOnly, Category="Milo|Show")
    FName ActiveCamera = TEXT("Wide");
    UPROPERTY(BlueprintReadOnly, Category="Milo|Show")
    FName ActiveCue = TEXT("Welcome");
    UPROPERTY(BlueprintReadOnly, Category="Milo|Show")
    FName ActiveTheme = TEXT("RoyalBlue");
    UPROPERTY(BlueprintReadOnly, Category="Milo|Show")
    FName ActiveAction = TEXT("Idle");
    UPROPERTY(BlueprintReadOnly, Category="Milo|Show")
    FString Caption = TEXT("Welkom bij Milo & Friends");
    UPROPERTY(BlueprintReadOnly, Category="Milo|Show")
    float ShowElapsedSeconds = 0.0f;

    // Authored targets and performance levels from layout.show_spots. Keys are
    // exactly ShowSpot_XX; world positions are Unreal centimetres.
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Lightshow")
    TMap<FName,FVector> ShowSpotBaselineTargets;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Lightshow")
    TMap<FName,FVector> ShowSpotPerformanceTargets;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Lightshow")
    TMap<FName,float> ShowSpotPerformanceIntensities;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Lightshow")
    TMap<FName,FLinearColor> ShowSpotPerformanceColors;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Lightshow")
    TMap<FName,int32> ShowSpotPaletteIndices;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Milo|Lightshow")
    TMap<FName,FName> ShowSpotLensMaterials;
    UPROPERTY(BlueprintReadOnly, Category="Milo|Lightshow")
    EMiloLightShowPreset LightShowPreset = EMiloLightShowPreset::WarmIdle;
    UPROPERTY(BlueprintReadOnly, Category="Milo|Lightshow")
    bool bLightShowChoreography = false;
    UPROPERTY(BlueprintReadOnly, Category="Milo|Lightshow")
    float LightShowElapsedSeconds = 0.0f;
    UPROPERTY(BlueprintReadOnly, Category="Milo|Lightshow")
    int32 ManagedShowSpotCount = 0;
    UPROPERTY(BlueprintAssignable, Category="Milo|Events")
    FOnMiloLightShowChanged OnLightShowChanged;

    UPROPERTY(BlueprintAssignable, Category="Milo|Events") FOnMiloNumber OnNumberDrawn;
    UPROPERTY(BlueprintAssignable, Category="Milo|Events") FOnMiloAction OnActionChanged;
    UPROPERTY(BlueprintAssignable, Category="Milo|Events") FOnMiloCue OnCueChanged;
    UPROPERTY(BlueprintAssignable, Category="Milo|Events") FOnMiloCamera OnCameraChanged;
    UPROPERTY(BlueprintAssignable, Category="Milo|Events") FOnMiloMode OnModeChanged;
    UPROPERTY(BlueprintAssignable, Category="Milo|Events") FOnMiloTheme OnThemeChanged;

    UFUNCTION(BlueprintCallable, Category="Milo|Lightshow") bool SetLightShowPreset(EMiloLightShowPreset Preset);
    UFUNCTION(BlueprintCallable, Category="Milo|Lightshow") void CycleLightShowPreset();
    UFUNCTION(BlueprintCallable, Category="Milo|Lightshow") bool SetLightShowChoreography(bool bEnabled);
    UFUNCTION(BlueprintCallable, Category="Milo|Lightshow") void ToggleLightShowChoreography();
    UFUNCTION(BlueprintCallable, Category="Milo|Lightshow") void ResetLightShow();
    UFUNCTION(BlueprintPure, Category="Milo|Lightshow") FString GetLightShowPresetLabel() const;

    UFUNCTION(BlueprintCallable, Category="Milo|Scene") void SetDeskVisible(bool bVisible);
    UFUNCTION(BlueprintCallable, Category="Milo|Props") bool SetMagicPropsInHands(bool bAttached);
    UFUNCTION(BlueprintCallable, Category="Milo|Show") void StartShow();
    UFUNCTION(BlueprintCallable, Category="Milo|Show") void TogglePause();
    UFUNCTION(BlueprintCallable, Category="Milo|Show") void EmergencyStop();
    UFUNCTION(BlueprintCallable, Category="Milo|Show") void Rehearse();
    UFUNCTION(BlueprintCallable, Category="Milo|Show") bool SwitchCamera(FName CameraName, float BlendSeconds = 0.85f);
    UFUNCTION(BlueprintCallable, Category="Milo|Show") void ApplyCue(FName CueName);
    UFUNCTION(BlueprintCallable, Category="Milo|Show") void NextCue();
    UFUNCTION(BlueprintCallable, Category="Milo|Show") void SetAutoDirector(bool bEnabled);
    UFUNCTION(BlueprintCallable, Category="Milo|Show") bool PlayMiloAction(FName ActionName, bool bLoop = false);
    UFUNCTION(BlueprintCallable, Category="Milo|Animation") bool PlayMiloActionAuto(FName ActionName);
    UFUNCTION(BlueprintPure, Category="Milo|Animation") bool IsMiloActionLooping(FName ActionName) const;
    UFUNCTION(BlueprintPure, Category="Milo|Animation") TArray<FName> GetAvailableMiloActions() const;
    UFUNCTION(BlueprintCallable, Category="Milo|Animation") bool CycleMiloAction();
    UFUNCTION(BlueprintCallable, Category="Milo|Movement") bool MoveMiloToStagePosition(FVector Target, float Speed = 115.0f);
    UFUNCTION(BlueprintCallable, Category="Milo|Movement") void StopMiloMovement(bool bFaceAudience = true);
    UFUNCTION(BlueprintPure, Category="Milo|Animation") TArray<FName> GetAvailableMiloMorphTargets() const;
    UFUNCTION(BlueprintCallable, Category="Milo|Animation") bool SetMiloMorphWeight(FName MorphTargetName, float Weight);
    UFUNCTION(BlueprintCallable, Category="Milo|Animation") void ResetMiloMorphs();
    // These calls drive authored blend shapes. They are manual controls, not speech recognition.
    UFUNCTION(BlueprintCallable, Category="Milo|Face") bool SetMiloBlink(float LeftWeight, float RightWeight);
    UFUNCTION(BlueprintCallable, Category="Milo|Face") bool SetMiloGaze(float Horizontal, float Vertical);
    UFUNCTION(BlueprintCallable, Category="Milo|Face") bool SetMiloViseme(FName Viseme, float Weight = 1.0f);
    UFUNCTION(BlueprintCallable, Category="Milo|Face") bool SetMiloJawOpen(float Weight);
    UFUNCTION(BlueprintCallable, Category="Milo|Face") bool NeutralMiloMouth();
    UFUNCTION(BlueprintCallable, Category="Milo|Face") int32 SetMiloExpressionWeights(const TMap<FName,float>& Weights, bool bResetAll = false);
    UFUNCTION(BlueprintCallable, Category="Milo|Show") void SetCaption(const FString& NewCaption);
    UFUNCTION(BlueprintCallable, Category="Milo|Show") void SetTheme(FName ThemeName);
    // Fail closed by default: only the isolated explicit launch flag enables local game writers.
    UFUNCTION(BlueprintPure, Category="Milo|Platform") bool CanUseStandaloneGameControls() const;
    UFUNCTION(BlueprintCallable, Category="Milo|Bingo") int32 DrawNumber();
    UFUNCTION(BlueprintCallable, Category="Milo|Bingo") bool UndoNumber();
    UFUNCTION(BlueprintCallable, Category="Milo|Bingo") void ResetRound(int32 NewRound = 1);
    UFUNCTION(BlueprintCallable, Category="Milo|Bingo") void NextRound();
    UFUNCTION(BlueprintPure, Category="Milo|Bingo") FString BingoLetter(int32 Number) const;
protected:
    virtual void BeginPlay() override;
private:
    friend class UMiloPlatformStudioSubsystem;
    bool ApplyPlatformProjection(int32 Round, const TArray<int32>& Numbers, int32 LastNumber, bool bHold, bool bEnded);
    void PlatformSpin();
    bool PlatformReveal(int32 OfficialNumber);
    void PlatformDisconnect();
    UPROPERTY(Transient) TObjectPtr<UCanvasRenderTarget2D> BoardTarget;
    UPROPERTY(Transient) TObjectPtr<UMaterialInstanceDynamic> BoardMID;
    UPROPERTY(Transient) TObjectPtr<UCanvasRenderTarget2D> DeskBoardTarget;
    UPROPERTY(Transient) TObjectPtr<UMaterialInstanceDynamic> DeskBoardMID;
    UPROPERTY(Transient) TArray<TObjectPtr<ALight>> ThemeLights;
    UPROPERTY(Transient) TArray<FLinearColor> ThemeOriginalColors;
    // Non-reflected runtime baselines. Weak pointers tolerate editor/game actor
    // deletion while keeping the original scene sources and user lights intact.
    struct FManagedShowSpot
    {
        TWeakObjectPtr<ASpotLight> Light;
        TWeakObjectPtr<AStaticMeshActor> Head;
        TWeakObjectPtr<UMaterialInstanceDynamic> LensMID;
        FName Id = NAME_None;
        FTransform RestLightTransform = FTransform::Identity;
        FTransform RestHeadTransform = FTransform::Identity;
        FVector BaselineTarget = FVector::ZeroVector;
        FVector PerformanceTarget = FVector::ZeroVector;
        FLinearColor RestColor = FLinearColor::White;
        FLinearColor CurrentColor = FLinearColor::White;
        FLinearColor PerformanceColor = FLinearColor::White;
        float RestIntensity = 0.f;
        float CurrentIntensity = 0.f;
        float PerformanceIntensity = 0.f;
        float CurrentLensStrength = .24f;
        int32 PaletteIndex = 0;
    };
    struct FManagedShowAmbient
    {
        TWeakObjectPtr<ULightComponent> Component;
        float RestIntensity = 0.f;
        float CurrentIntensity = 0.f;
    };
    TArray<FManagedShowSpot> ShowSpotStates;
    TArray<FManagedShowAmbient> ShowAmbientStates;
    void ResolveLightShowActors();
    void TickLightShow(float DeltaSeconds, bool bAdvanceChoreography);
    void RestoreLightShowBaselines();
    FTimerHandle ActionTimer;
    float CameraElapsed = 0.0f;
    float CageImpulse = 0.0f;
    int32 AutoCameraIndex = 0;
    float MiloMovementSpeed = 115.0f;
    FRotator MiloRestRotation = FRotator::ZeroRotator;
    FTransform HatDeskTransform = FTransform::Identity;
    FTransform WandDeskTransform = FTransform::Identity;
    void TickMiloMovement(float DeltaSeconds);
    FName ResolveMiloMorphTarget(FName Requested) const;
    void ResolveSceneActors();
    void InitializeBoard();
    void UpdateBoard();
    void ReturnToIdle();
    void ChangeMode(EMiloShowMode NewMode);
    UFUNCTION() void PaintBoard(UCanvas* Canvas, int32 Width, int32 Height);
    UFUNCTION() void PaintDeskBoard(UCanvas* Canvas, int32 Width, int32 Height);
};
