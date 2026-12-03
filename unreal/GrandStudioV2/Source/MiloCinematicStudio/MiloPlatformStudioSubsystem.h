#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "Interfaces/IHttpRequest.h"
#include "Interfaces/IHttpResponse.h"
#include "MiloPlatformStudioSubsystem.generated.h"

class AMiloShowDirector;
class AMiloStudioLightRig;
class AMiloGrandStudioDirector;
class FJsonObject;
class UTextureRenderTarget2D;
class USceneCaptureComponent2D;

/** Opt-in platform visualization only; all game and programme-audio ownership remains upstream. */
UCLASS()
class MILOCINEMATICSTUDIO_API UMiloPlatformStudioSubsystem : public UTickableWorldSubsystem
{
    GENERATED_BODY()
public:
    virtual bool ShouldCreateSubsystem(UObject* Outer) const override;
    virtual void Initialize(FSubsystemCollectionBase& Collection) override;
    virtual void Deinitialize() override;
    virtual void Tick(float DeltaTime) override;
    virtual TStatId GetStatId() const override;
    UFUNCTION(BlueprintPure, Category="Milo|Platform|Preview")
    UTextureRenderTarget2D* GetLocalPreviewTarget() const { return PreviewTarget; }
protected:
    virtual bool DoesSupportWorldType(EWorldType::Type WorldType) const override;
private:
    TWeakObjectPtr<AMiloShowDirector> Director;
    TWeakObjectPtr<AMiloStudioLightRig> Rig;
    TWeakObjectPtr<AMiloGrandStudioDirector> Grand;
    UPROPERTY(Transient) TObjectPtr<UTextureRenderTarget2D> PreviewTarget;
    UPROPERTY(Transient) TObjectPtr<USceneCaptureComponent2D> PreviewCapture;
    void UpdateLocalPreview();
    FHttpRequestPtr Request;
    FString NativeInstance, EngineId, GameId, Environment, LocalToken, Url, Epoch, Scene, PreparedCamera, JournalPath, LastSeenCommit, CurrentCueId;
    double LastCommandSequence = 0, Generation = 0, Sequence = 0, GameVersion = 0, StudioVersion = 0;
    double NextPoll = 0, LastHeartbeat = -10, LastGoodPacket = 0, RequestStarted = 0;
    FName AppliedExpression = NAME_None, AppliedLightPreset = NAME_None;
    FString AppliedLook, AppliedLightScene, AppliedLightCue;
    bool ApplyMiloExpression(const FString& Expression);
    bool ApplyMiloLook(const FString& Look);
    void CancelVisualMotions(const FString& Reason, bool bServerAlreadySettled);
    bool bReady = false, bStopping = false, bSnapshotSeen = false, bDisconnected = true;
    struct FAck { FString Id, Status, Error; double Game = 0, Studio = 0; };
    struct FMotion { FString Id, Type, Target; double Started = 0, CompleteAfter = 0, Deadline = 0; int32 GuestRouteSerial = 0; FString CueId; };
    TMap<FString, FAck> Receipts;
    TArray<FString> ReceiptOrder;
    TArray<FAck> PendingAcks;
    TArray<FMotion> Motions;
    TMap<FString, TSharedPtr<FJsonObject>> DeferredCommands;
    FAck InFlightAck;
    FString InFlightAction;
    bool ResolveActors();
    bool LoadConfiguration();
    void SendNext();
    void OnComplete(FHttpRequestPtr HttpRequest, FHttpResponsePtr Response, bool bSuccessful);
    bool ApplyPacket(const TSharedPtr<FJsonObject>& Packet);
    void ApplyCommand(const TSharedPtr<FJsonObject>& Command, double ServerTime, bool bAccepted = false);
    void CheckMotions();
    bool QueueAck(const FAck& Ack);
    bool SaveJournal() const;
    bool LoadJournal();
    TSharedRef<FJsonObject> Capabilities() const;
    void ApplyScene(const FString& NewScene, bool bRecovery);
    void DisconnectPresentation();
};
