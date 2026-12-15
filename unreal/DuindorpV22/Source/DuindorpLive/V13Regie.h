#pragma once
#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "GameFramework/HUD.h"
#include "V13Regie.generated.h"
struct FStudioV13;
UCLASS()
class AV13Titels : public AHUD
{
    GENERATED_BODY()
public:
    void DrawHUD() override;
    FString Boven, Midden, Onder;
    bool bGroot=false,bNood=false;
};
UCLASS()
class UV13Regie : public UTickableWorldSubsystem
{
    GENERATED_BODY()
public:
    bool DoesSupportWorldType(EWorldType::Type T) const override { return T==EWorldType::PIE || T==EWorldType::Game; }
    TStatId GetStatId() const override { RETURN_QUICK_DECLARE_CYCLE_STAT(UV13Regie,STATGROUP_Tickables); }
    void Tick(float dt) override;
    void Deinitialize() override;
    FStudioV13* Studio = nullptr;
};
