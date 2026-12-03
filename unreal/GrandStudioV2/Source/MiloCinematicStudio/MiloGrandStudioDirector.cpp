#include "MiloGrandStudioDirector.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "MiloStudioLightRig.h"
#include "CineCameraActor.h"
#include "Components/InputComponent.h"
#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/SpotLight.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Animation/SkeletalMeshActor.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"

namespace
{
    const FName DoorTag(TEXT("MiloGrandGuestDoor"));
    const FName WaypointTag(TEXT("MiloGrandGuestWaypoint"));
    const FName CameraTag(TEXT("MiloGrandCamera"));
    const FName PlanetTag(TEXT("MiloGrandPlanet"));
    const FName YokeTag(TEXT("MiloGrandYoke"));
    const FName SpotTag(TEXT("MiloLiveSpot"));
    const FName LegacySpotTag(TEXT("MiloShowSpot"));

    float SafeFloat(float V, float Fallback)
    {
        return FMath::IsFinite(V) ? V : Fallback;
    }

    float SmoothUnit(float V)
    {
        V = FMath::Clamp(V, 0.0f, 1.0f);
        return V * V * (3.0f - 2.0f * V);
    }

    FTransform InterpolatePose(const FTransform& A, const FTransform& B, float T)
    {
        return FTransform(FQuat::Slerp(A.GetRotation(), B.GetRotation(), T).GetNormalized(),
                          FMath::Lerp(A.GetLocation(), B.GetLocation(), T),
                          FMath::Lerp(A.GetScale3D(), B.GetScale3D(), T));
    }

    bool Movable(const AActor* A)
    {
        return IsValid(A) && IsValid(A->GetRootComponent()) &&
               A->GetRootComponent()->Mobility == EComponentMobility::Movable;
    }

    bool NearBox(const AActor* A, const FBox& Box)
    {
        if (!IsValid(A) || !Box.IsValid) return false;
        const FBox ActorBox = A->GetComponentsBoundingBox(true, false);
        return ActorBox.IsValid ? Box.Intersect(ActorBox) : Box.IsInsideOrOn(A->GetActorLocation());
    }
}

AMiloGrandStudioDirector::AMiloGrandStudioDirector()
{
    PrimaryActorTick.bCanEverTick = true;
    PrimaryActorTick.TickInterval = 1.0f / 30.0f;
    bReplicates = false;
}

void AMiloGrandStudioDirector::BeginPlay()
{
    Super::BeginPlay();
    BindScene();
    BindDirectors();
    BindKeyboard();
    UE_LOG(LogTemp, Log, TEXT("Milo Grand V20: %d door(s), %d cameras, %d planets, %d yaw fixtures"),
           Doors.Num(), CameraRestTransforms.Num(), Spins.Num(), Yokes.Num());
}

void AMiloGrandStudioDirector::BindScene()
{
    TSet<AStaticMeshActor*> Seen;
    for (int32 I = 0; I < GuestDoorActors.Num(); ++I)
    {
        AStaticMeshActor* A = GuestDoorActors[I].Get();
        if (!Movable(A) || Seen.Contains(A) || !A->ActorHasTag(DoorTag) ||
            !GuestDoorClosedLocations.IsValidIndex(I) || !GuestDoorOpenLocations.IsValidIndex(I) ||
            !GuestDoorClosedRotations.IsValidIndex(I) || !GuestDoorOpenRotations.IsValidIndex(I))
            continue;
        UStaticMeshComponent* C = A->GetStaticMeshComponent();
        if (!IsValid(C) || !IsValid(C->GetStaticMesh())) continue;
        const FVector L0 = GuestDoorClosedLocations[I], L1 = GuestDoorOpenLocations[I];
        const FRotator R0 = GuestDoorClosedRotations[I], R1 = GuestDoorOpenRotations[I];
        const FTransform Rest = A->GetActorTransform();
        if (L0.ContainsNaN() || L1.ContainsNaN() || R0.ContainsNaN() || R1.ContainsNaN() ||
            FVector::Distance(L0, L1) > 600.0 || FVector::Distance(Rest.GetLocation(), L0) > 10.0 ||
            Rest.GetRotation().AngularDistance(R0.Quaternion()) > FMath::DegreesToRadians(5.0))
        {
            UE_LOG(LogTemp, Warning, TEXT("Milo Grand: invalid door placement, refusing to control %s"), *A->GetName());
            continue;
        }
        const FTransform Closed(R0.Quaternion(), L0, Rest.GetScale3D());
        const FTransform Open(R1.Quaternion(), L1, Rest.GetScale3D());
        if (FVector::DistSquared(L0,L1) < 1.0 && Closed.GetRotation().AngularDistance(Open.GetRotation()) < .02)
            continue;
        FDoor& D = Doors.AddDefaulted_GetRef();
        D.Actor = A;
        D.Mesh = C;
        D.Rest = Rest;
        D.Closed = Closed;
        D.Open = Open;
        D.RestCollision = C->GetCollisionEnabled();
        D.RestPawnResponse = C->GetCollisionResponseToChannel(ECC_Pawn);

        // Conservative whole swing envelope (including all intermediate hinge
        // positions) plus safety margin. Never relocate a guest or pawn to clear it.
        const FBox LocalMeshBounds = C->GetStaticMesh()->GetBoundingBox();
        for (int32 Sample = 0; Sample <= 24; ++Sample)
            D.SwingBounds += LocalMeshBounds.TransformBy(InterpolatePose(Closed, Open, float(Sample) / 24.0f));
        D.SwingBounds = D.SwingBounds.ExpandBy(18.0);
        Seen.Add(A);
    }
    // V20 map is authored in the closed pose with functioning collision.
    // Preserve that baseline; repair a no-collision component for this door
    // only, never modify any architecture actor.
    SetDoorCollision(true);
    for (const auto& P : CameraActors)
    {
        ACineCameraActor* Cam = P.Value.Get();
        if (P.Key.IsNone() || !Movable(Cam) || !Cam->ActorHasTag(CameraTag)) continue;
        if (CameraRestTransforms.Contains(P.Key)) continue;
        CameraRestTransforms.Add(P.Key, Cam->GetActorTransform());
        CameraOrder.Add(P.Key);
    }
    CameraOrder.Sort([](FName A, FName B) { return A.LexicalLess(B); });
    for (int32 I = 0; I < PlanetActors.Num(); ++I)
    {
        AStaticMeshActor* A = PlanetActors[I].Get();
        if (!Movable(A) || Seen.Contains(A) || !A->ActorHasTag(PlanetTag)) continue;
        Seen.Add(A);
        FSpin& S = Spins.AddDefaulted_GetRef();
        S.Actor = A; S.Rest = A->GetActorQuat();
        const float Rate = PlanetRotationDegreesPerSecond.IsValidIndex(I) ? PlanetRotationDegreesPerSecond[I] : 2.0f;
        S.DegreesPerSecond = FMath::Clamp(SafeFloat(Rate, 2.0f), -12.0f, 12.0f);
    }
    TSet<ASpotLight*> SeenSpots;
    for (int32 I = 0; I < MovingYokeActors.Num(); ++I)
    {
        AStaticMeshActor* A = MovingYokeActors[I].Get();
        ASpotLight* Light = MovingYokeSpotActors.IsValidIndex(I) ? MovingYokeSpotActors[I].Get() : nullptr;
        if (!Movable(A) || Seen.Contains(A) || !A->ActorHasTag(YokeTag) ||
            !IsValid(Light) || SeenSpots.Contains(Light) ||
            !Light->ActorHasTag(SpotTag) || Light->ActorHasTag(LegacySpotTag) ||
            FVector::Distance(A->GetActorLocation(), Light->GetActorLocation()) > 250.0)
            continue;
        Seen.Add(A); SeenSpots.Add(Light);
        FYoke& Y = Yokes.AddDefaulted_GetRef();
        Y.Actor = A; Y.Spot = Light; Y.Rest = A->GetActorRotation();
        Y.YawOffset = FRotator::NormalizeAxis(Y.Rest.Yaw - Light->GetActorRotation().Yaw);
    }
}

void AMiloGrandStudioDirector::BindDirectors()
{
    if (!GetWorld()) return;
    if (!IsValid(Director.Get()))
    {
        for (TActorIterator<AMiloShowDirector> It(GetWorld()); It; ++It)
        {
            if (!IsValid(*It)) continue;
            Director = *It;
            Director->OnCameraChanged.AddUniqueDynamic(this, &AMiloGrandStudioDirector::HandleCameraChanged);
            Director->OnModeChanged.AddUniqueDynamic(this, &AMiloGrandStudioDirector::HandleModeChanged);
            bShowPaused = Director->Mode == EMiloShowMode::Paused;
            bShowStopped = Director->Mode == EMiloShowMode::Stopped;
            for (const FName Name : CameraOrder)
            {
                const auto* Value = CameraActors.Find(Name);
                if (!Value || !IsValid(Value->Get())) continue;
                // Refuse conflicting names. Never override Wide/Milo/etc.
                auto* Existing = Director->Cameras.Find(Name);
                if (!Existing)
                {
                    Director->Cameras.Add(Name, *Value);
                    CameraKeysAdded.Add(Name);
                }
                else if (Existing->Get() != Value->Get())
                    UE_LOG(LogTemp, Warning, TEXT("Milo Grand: camera name conflict %s, keeping original"), *Name.ToString());
            }
            break;
        }
    }
    if (!IsValid(LightRig.Get()))
    {
        for (TActorIterator<AMiloStudioLightRig> It(GetWorld()); It; ++It)
            if (IsValid(*It)) { LightRig = *It; AddTickPrerequisiteActor(LightRig.Get()); break; }
    }
}

void AMiloGrandStudioDirector::BindKeyboard()
{
    // The integrated renderer accepts controls only through the leased platform bridge.
    if (!FParse::Param(FCommandLine::Get(), TEXT("MiloStandaloneRehearsal")) || FParse::Param(FCommandLine::Get(), TEXT("MiloPlatformStudio"))) return;
    if (!bEnableKeyboard || IsValid(InputOwner.Get()) || !GetWorld()) return;
    APlayerController* PC = GetWorld()->GetFirstPlayerController();
    if (!IsValid(PC) || !PC->IsLocalController()) return;
    EnableInput(PC);
    if (!InputComponent) return;
    InputOwner = PC;
    InputComponent->bBlockInput = false;
    InputComponent->BindKey(EKeys::Home, IE_Pressed, this, &AMiloGrandStudioDirector::KeyboardDoor);
    InputComponent->BindKey(EKeys::Insert, IE_Pressed, this, &AMiloGrandStudioDirector::KeyboardEntrance);
    InputComponent->BindKey(EKeys::End, IE_Pressed, this, &AMiloGrandStudioDirector::KeyboardExit);
    InputComponent->BindKey(EKeys::PageUp, IE_Pressed, this, &AMiloGrandStudioDirector::NextCameraMove);
    InputComponent->BindKey(EKeys::PageDown, IE_Pressed, this, &AMiloGrandStudioDirector::KeyboardWide);
}

bool AMiloGrandStudioDirector::CanOperate() const
{
    return !bShowPaused && !bShowStopped;
}

bool AMiloGrandStudioDirector::SwingClear() const
{
    if (!GetWorld()) return false;
    for (const FDoor& D : Doors)
    {
        if (!D.Actor.IsValid()) continue;
        if (NearBox(GuestActor.Get(), D.SwingBounds)) return false;
        for (TActorIterator<APawn> It(GetWorld()); It; ++It)
            if (NearBox(*It, D.SwingBounds)) return false;
        if (IsValid(Director.Get()) && NearBox(Director->MiloActor.Get(), D.SwingBounds))
            return false;
    }
    return true;
}

void AMiloGrandStudioDirector::SetDoorCollision(bool bBlocked)
{
    for (const FDoor& D : Doors)
    {
        if (UStaticMeshComponent* C = D.Mesh.Get())
        {
            // Door geometry is still a physical blocker during movement;
            // collision is removed only once fully open and re-enabled on closing.
            const auto Wanted = bBlocked ? ECollisionEnabled::QueryAndPhysics : ECollisionEnabled::NoCollision;
            if (C->GetCollisionEnabled() != Wanted) C->SetCollisionEnabled(Wanted);
            if (bBlocked && C->GetCollisionResponseToChannel(ECC_Pawn) != ECR_Block)
                C->SetCollisionResponseToChannel(ECC_Pawn, ECR_Block);
        }
    }
}

bool AMiloGrandStudioDirector::SetDoorGoal(float Goal)
{
    if (!CanOperate() || Doors.IsEmpty()) return false;
    if (Goal < .5f && bGuestMoving) return false;
    Goal = Goal >= .5f ? 1.0f : 0.0f;
    if (FMath::IsNearlyEqual(DoorOpenFraction, Goal) && !bDoorMoving)
        return true;
    if (!SwingClear())
    {
        bDoorBlocked = true;
        UE_LOG(LogTemp, Warning, TEXT("Milo Grand: door request refused; swing envelope occupied"));
        return false;
    }
    DoorGoal = Goal;
    bDoorBlocked = false;
    bDoorMoving = true;
    bDoorOpen = false;
    SetDoorCollision(true);
    return true;
}

void AMiloGrandStudioDirector::TriggerGuestLight(float Seconds)
{
    if (IsValid(LightRig.Get())) LightRig->TriggerCue(TEXT("Guest"), FMath::Clamp(Seconds, 2.0f, 30.0f));
}

bool AMiloGrandStudioDirector::OpenGuestDoor()
{
    const bool WasClosed = !bDoorOpen;
    if (!SetDoorGoal(1.0f)) return false;
    if (WasClosed) TriggerGuestLight(12.0f);
    return true;
}

bool AMiloGrandStudioDirector::CloseGuestDoor()
{
    return SetDoorGoal(0.0f);
}

bool AMiloGrandStudioDirector::ToggleGuestDoor()
{
    return DoorGoal > .5f ? CloseGuestDoor() : OpenGuestDoor();
}

void AMiloGrandStudioDirector::ApplyDoorPose()
{
    const float T = SmoothUnit(DoorOpenFraction);
    for (const FDoor& D : Doors)
    {
        if (AStaticMeshActor* A = D.Actor.Get())
        {
            const FTransform Pose = InterpolatePose(D.Closed, D.Open, T);
            // The authored hinge swing may occupy its architectural jamb
            // volume; never sweep the door into the static frame. We perform
            // a conservative occupancy check separately before moving.
            A->SetActorLocationAndRotation(Pose.GetLocation(), Pose.GetRotation(), false, nullptr, ETeleportType::None);
        }
    }
}

void AMiloGrandStudioDirector::TickDoor(float Dt)
{
    if (!bDoorMoving) return;
    if (!SwingClear())
    {
        // Hold the existing pose & collision. Do not push, teleport, damage or
        // crush a pawn/guest. Continue only after the envelope is clear.
        bDoorBlocked = true;
        return;
    }
    bDoorBlocked = false;
    const float Duration = FMath::Clamp(SafeFloat(DoorDurationSeconds, 3.2f), 1.5f, 8.0f);
    DoorOpenFraction = FMath::FInterpConstantTo(DoorOpenFraction, DoorGoal, Dt, 1.0f / Duration);
    ApplyDoorPose();
    if (FMath::IsNearlyEqual(DoorOpenFraction, DoorGoal, .0001f))
    {
        DoorOpenFraction = DoorGoal;
        ApplyDoorPose();
        bDoorMoving = false;
        bDoorOpen = DoorGoal > .5f;
        SetDoorCollision(!bDoorOpen);
        OnGuestDoorSettled.Broadcast(bDoorOpen);
    }
}

bool AMiloGrandStudioDirector::IsGuestEligible(AActor* A) const
{
    if (!Movable(A) || A == this || A->IsA<AMiloShowDirector>() || A == Director.Get() || A == LightRig.Get())
        return false;
    if (IsValid(Director.Get()) && (A == Director->MiloActor.Get() ||
        A == Director->DeskActor.Get() || A == Director->CageActor.Get() ||
        A == Director->BallsActor.Get() || A == Director->BoardActor.Get() ||
        A == Director->DeskBoardActor.Get() || A == Director->HatActor.Get() ||
        A == Director->WandActor.Get())) return false;
    // Explicit guest registration may refer to a Pawn, a skeletal actor or a
    // custom movable Blueprint marked MiloGrandGuest. Never move set pieces.
    return (A->IsA<APawn>() || A->IsA<ASkeletalMeshActor>() || A->ActorHasTag(TEXT("MiloGrandGuest"))) &&
           !A->ActorHasTag(DoorTag) && !A->ActorHasTag(CameraTag) &&
           !A->ActorHasTag(PlanetTag) && !A->ActorHasTag(YokeTag) && !A->ActorHasTag(SpotTag) &&
           !A->ActorHasTag(WaypointTag) && !A->ActorHasTag(TEXT("MiloLiveHead"));
}

bool AMiloGrandStudioDirector::SetGuestActor(AActor* A)
{
    if (bGuestMoving) return false;
    if (A && !IsGuestEligible(A)) return false;
    GuestActor = A;
    return true;
}

bool AMiloGrandStudioDirector::CollectRoute(TArray<FVector>& OutPath) const
{
    OutPath.Reset();
    if (!GuestRouteWaypoints.IsEmpty())
    {
        for (const auto& P : GuestRouteWaypoints)
        {
            if (!IsValid(P.Get()) || !P->ActorHasTag(WaypointTag)) return false;
            OutPath.Add(P->GetActorLocation());
        }
    }
    else OutPath = GuestRouteWorld;
    if (OutPath.Num() < 2 || OutPath.Num() > 48) return false;
    for (const FVector& Point : OutPath) if (Point.ContainsNaN()) return false;
    return true;
}

bool AMiloGrandStudioDirector::MoveGuestActor(AActor* A, bool bEntering, float Speed)
{
    if (bGuestMoving) return false;
    ++GuestRouteSerial;
    GuestRouteOutcome = EMiloGuestRouteOutcome::Failed;
    GuestRouteReason = TEXT("Guest missing, ineligible or studio paused.");
    if (!CanOperate() || !IsGuestEligible(A)) return false;
    TArray<FVector> Path;
    if (!CollectRoute(Path)) { GuestRouteReason = TEXT("The authored guest route is incomplete."); return false; }
    if (!bEntering)
        for (int32 I = 0, J = Path.Num() - 1; I < J; ++I, --J) Path.Swap(I, J);
    const FVector Start = A->GetActorLocation();
    const float Height = float(Start.Z - Path[0].Z);
    // Authored floor route; carry the real actor origin (e.g. capsule center)
    // above the floor. No snap to a distant start, nor arbitrary teleport.
    if (FVector::Dist2D(Start, Path[0]) > 350.0 || FMath::Abs(Height) > 220.0f)
    {
        GuestRouteReason = TEXT("The guest is not at the authored route start.");
        UE_LOG(LogTemp, Warning, TEXT("Milo Grand: place registered guest at the route start first"));
        return false;
    }
    if (!SetGuestActor(A) || !OpenGuestDoor())
    {
        GuestRouteOutcome = bDoorBlocked ? EMiloGuestRouteOutcome::Blocked : EMiloGuestRouteOutcome::Failed;
        GuestRouteReason = bDoorBlocked ? TEXT("The guest door is blocked.") : TEXT("The guest door or actor is unavailable.");
        return false;
    }
    for (FVector& Point : Path) Point.Z += Height;
    ActiveGuestPath = MoveTemp(Path);
    GuestSpeed = FMath::Clamp(SafeFloat(Speed, 110.0f), 45.0f, 180.0f);
    GuestCurrentSpeed = 0.0f;
    GuestPoint = 0;
    GuestLightRefresh = 0.0f;
    bGuestMoving = true;
    GuestRouteOutcome = EMiloGuestRouteOutcome::Running;
    GuestRouteReason.Empty();
    return true;
}

void AMiloGrandStudioDirector::StopGuestMovement()
{
    if (bGuestMoving)
    {
        bGuestMoving = false;
        ActiveGuestPath.Reset();
        GuestCurrentSpeed = 0.0f;
        GuestRouteOutcome = EMiloGuestRouteOutcome::Cancelled;
        GuestRouteReason = TEXT("Guest movement was stopped before the route finished.");
        OnGuestRouteFinished.Broadcast(false);
    }
}

void AMiloGrandStudioDirector::TickGuest(float Dt)
{
    if (!bGuestMoving || !bDoorOpen || bDoorMoving) return;
    AActor* A = GuestActor.Get();
    if (!IsGuestEligible(A) || !ActiveGuestPath.IsValidIndex(GuestPoint))
    {
        StopGuestMovement();
        GuestRouteOutcome = EMiloGuestRouteOutcome::Failed;
        GuestRouteReason = TEXT("The registered guest or route disappeared during movement.");
        return;
    }
    GuestLightRefresh -= Dt;
    if (GuestLightRefresh <= 0.0f)
    {
        TriggerGuestLight(22.0f);
        GuestLightRefresh = 18.0f;
    }
    const FVector Old = A->GetActorLocation();
    const FVector Goal = ActiveGuestPath[GuestPoint];
    const double Distance = FVector::Distance(Old, Goal);
    if (Distance < 4.0)
    {
        ++GuestPoint;
        if (!ActiveGuestPath.IsValidIndex(GuestPoint))
        {
            bGuestMoving = false;
            GuestCurrentSpeed = 0.0f;
            ActiveGuestPath.Reset();
            // A still-occupied swing leaves the door open; operator can
            // close it after everyone is out of the hinge arc.
            CloseGuestDoor();
            SwitchBackToWide();
            GuestRouteOutcome = EMiloGuestRouteOutcome::Completed;
            GuestRouteReason.Empty();
            OnGuestRouteFinished.Broadcast(true);
        }
        return;
    }
    float DesiredSpeed = GuestSpeed;
    if (GuestPoint == ActiveGuestPath.Num() - 1)
        DesiredSpeed = FMath::Min(GuestSpeed, FMath::Max(35.0f, float(Distance) * 1.6f));
    GuestCurrentSpeed = FMath::FInterpConstantTo(GuestCurrentSpeed, DesiredSpeed, Dt, 180.0f);
    const FVector Delta = Goal - Old;
    // Footpath contains validated stair risers. On ascent, first raise by the
    // authored floor delta, then move horizontally. On descent, traverse the
    // edge before lowering. All stages are swept; no bypass of collision.
    FVector Leg = Delta;
    if (FVector::Dist2D(Goal, Old) > 4.0)
    {
        if (Delta.Z > 1.0 && Delta.Z <= 30.0) Leg = FVector(0,0,Delta.Z);
        else if (Delta.Z < -1.0 && Delta.Z >= -30.0) Leg.Z = 0.0;
    }
    const FVector Next = Old + Leg.GetSafeNormal() * FMath::Min(Leg.Size(), double(GuestCurrentSpeed * Dt));
    FHitResult Hit;
    A->SetActorLocation(Next, true, &Hit, ETeleportType::None);
    if (Hit.bBlockingHit && FVector::Distance(A->GetActorLocation(), Goal) > 4.0)
    {
        UE_LOG(LogTemp, Warning, TEXT("Milo Grand: guest route blocked; stopping with door safely open"));
        StopGuestMovement();
        GuestRouteOutcome = EMiloGuestRouteOutcome::Blocked;
        GuestRouteReason = TEXT("The guest route was blocked by a collision.");
        return;
    }
    // No forced animation or character fabrication: the registered guest
    // Blueprint may drive its own walking animation using its movement state.
    const FVector Horizontal(Delta.X, Delta.Y, 0.0);
    if (!Horizontal.IsNearlyZero())
    {
        const FRotator Current = A->GetActorRotation();
        const FRotator Target(Current.Pitch, Horizontal.Rotation().Yaw, Current.Roll);
        A->SetActorRotation(FMath::RInterpTo(Current, Target, Dt, 3.0f));
    }
}

bool AMiloGrandStudioDirector::PlayGuestEntrance()
{
    // Camera + lighting + door are useful even with no registered guest.
    if (IsValid(GuestActor.Get()))
    {
        if (!MoveGuestActor(GuestActor.Get(), true, 110.0f)) return false;
    }
    else if (!OpenGuestDoor()) return false;
    TriggerGuestLight(25.0f);
    PlayCameraMove(GuestCameraName, 0.0f);
    return true;
}

bool AMiloGrandStudioDirector::PlayGuestExit()
{
    if (IsValid(GuestActor.Get()))
    {
        if (!MoveGuestActor(GuestActor.Get(), false, 110.0f)) return false;
    }
    else if (!OpenGuestDoor()) return false;
    TriggerGuestLight(25.0f);
    PlayCameraMove(GuestCameraName, 0.0f);
    return true;
}

bool AMiloGrandStudioDirector::PlayCameraMove(FName CameraName, float DurationSeconds)
{
    if (!CanOperate()) return false;
    BindDirectors();
    if (!IsValid(Director.Get())) return false;
    const auto* Value = CameraActors.Find(CameraName);
    const FTransform* Rest = CameraRestTransforms.Find(CameraName);
    ACineCameraActor* Cam = Value ? Value->Get() : nullptr;
    const auto* Registered = Director->Cameras.Find(CameraName);
    if (!IsValid(Cam) || !Rest || !Registered || Registered->Get() != Cam) return false;
    const bool AlreadySelected = Director->ActiveCamera == CameraName;
    if (!AlreadySelected)
        Cam->SetActorTransform(*Rest);
    CameraMoveStart = Cam->GetActorTransform();
    CameraMoveEnd = *Rest;
    const FVector* EndLocation = CameraEndLocations.Find(CameraName);
    const FRotator* EndRotation = CameraEndRotations.Find(CameraName);
    if (EndLocation && !EndLocation->ContainsNaN() &&
        FVector::Distance(Rest->GetLocation(), *EndLocation) <= 600.0)
        CameraMoveEnd.SetLocation(*EndLocation);
    if (EndRotation && !EndRotation->ContainsNaN() &&
        Rest->GetRotation().AngularDistance(EndRotation->Quaternion()) <= FMath::DegreesToRadians(60.0))
        CameraMoveEnd.SetRotation(EndRotation->Quaternion());
    const float* AuthoredDuration = CameraMoveDurations.Find(CameraName);
    const float DefaultDuration = AuthoredDuration ? SafeFloat(*AuthoredDuration, 6.0f) : 6.0f;
    const float RequestedDuration = SafeFloat(DurationSeconds, 0.0f);
    CameraDuration = FMath::Clamp(RequestedDuration > 0.0f ? RequestedDuration : DefaultDuration, 4.0f, 24.0f);
    CameraDuration = FMath::Max(CameraDuration, float(FVector::Distance(CameraMoveStart.GetLocation(), CameraMoveEnd.GetLocation()) / 55.0));
    CameraClock = 0.0f;
    CameraStartDelay = AlreadySelected ? 0.0f : 1.05f;
    ActiveGrandCamera = CameraName;
    bCameraMoving = !CameraMoveStart.Equals(CameraMoveEnd, .001f);
    if (!Director->SwitchCamera(CameraName, AlreadySelected ? 0.0f : 1.0f))
    {
        ActiveGrandCamera = NAME_None; bCameraMoving = false;
        return false;
    }
    CameraResetDelay = 1.2f;
    return true;
}

void AMiloGrandStudioDirector::HandleCameraChanged(FName Name)
{
    if (!ActiveGrandCamera.IsNone() && Name != ActiveGrandCamera)
    {
        ActiveGrandCamera = NAME_None;
        bCameraMoving = false;
        CameraResetDelay = 1.4f;
    }
}

void AMiloGrandStudioDirector::RestoreOtherCameras()
{
    if (!IsValid(Director.Get())) return;
    for (const auto& Pair : CameraRestTransforms)
    {
        if (Director->ActiveCamera == Pair.Key) continue; // don't cut the live feed
        const auto* Cam = CameraActors.Find(Pair.Key);
        if (Cam && IsValid(Cam->Get()))
            Cam->Get()->SetActorTransform(Pair.Value);
    }
}

void AMiloGrandStudioDirector::SwitchBackToWide()
{
    if (IsValid(Director.Get())) Director->SwitchCamera(WideCameraName, 1.2f);
    ActiveGrandCamera = NAME_None;
    bCameraMoving = false;
    CameraResetDelay = 1.4f;
}

void AMiloGrandStudioDirector::ResetCameraMove()
{
    SwitchBackToWide();
}

void AMiloGrandStudioDirector::NextCameraMove()
{
    if (CameraOrder.IsEmpty() || !CanOperate()) return;
    const int32 Index = CameraOrder.IndexOfByKey(ActiveGrandCamera);
    for (int32 Offset = 1; Offset <= CameraOrder.Num(); ++Offset)
        if (PlayCameraMove(CameraOrder[(Index + Offset) % CameraOrder.Num()], 0.0f)) break;
}

void AMiloGrandStudioDirector::TickCameras(float Dt)
{
    if (CameraResetDelay > 0.0f)
    {
        CameraResetDelay -= Dt;
        if (CameraResetDelay <= 0.0f) RestoreOtherCameras();
    }
    if (!bCameraMoving || ActiveGrandCamera.IsNone() || !IsValid(Director.Get())) return;
    if (Director->ActiveCamera != ActiveGrandCamera)
    {
        HandleCameraChanged(Director->ActiveCamera); return;
    }
    const auto* Value = CameraActors.Find(ActiveGrandCamera);
    if (!Value || !IsValid(Value->Get())) { bCameraMoving = false; return; }
    if (CameraStartDelay > 0.0f) { CameraStartDelay -= Dt; return; }
    CameraClock = FMath::Min(CameraDuration, CameraClock + Dt);
    Value->Get()->SetActorTransform(InterpolatePose(CameraMoveStart, CameraMoveEnd, SmoothUnit(CameraClock / CameraDuration)));
    if (CameraClock >= CameraDuration) bCameraMoving = false;
}

void AMiloGrandStudioDirector::TickCeiling(float Dt)
{
    if (CanOperate()) for (FSpin& S : Spins)
    {
        if (AStaticMeshActor* A = S.Actor.Get())
        {
            S.Angle = FMath::Fmod(S.Angle + Dt * S.DegreesPerSecond, 360.0f);
            const FQuat Spin(FVector::UpVector, FMath::DegreesToRadians(double(S.Angle)));
            A->SetActorRotation((Spin * S.Rest).GetNormalized());
        }
    }
    for (const FYoke& Y : Yokes)
    {
        AStaticMeshActor* A = Y.Actor.Get();
        ASpotLight* Spot = Y.Spot.Get();
        if (!IsValid(A) || !IsValid(Spot)) continue;
        const FRotator Current = A->GetActorRotation();
        const FRotator Target(Y.Rest.Pitch, FRotator::NormalizeAxis(Spot->GetActorRotation().Yaw + Y.YawOffset), Y.Rest.Roll);
        const FRotator Next = FMath::RInterpTo(Current, Target, Dt, 6.0f);
        if (!Current.Equals(Next, .02)) A->SetActorRotation(Next);
    }
}

void AMiloGrandStudioDirector::HandleModeChanged(EMiloShowMode Mode)
{
    bShowPaused = Mode == EMiloShowMode::Paused;
    bShowStopped = Mode == EMiloShowMode::Stopped;
    if (bShowStopped)
    {
        // Emergency stop freezes the door safely in situ. No forced closing
        // on a guest. Resume/rehearse then Home closes or opens as requested.
        bDoorMoving = false; bDoorBlocked = false;
        DoorGoal = DoorOpenFraction;
        bDoorOpen = FMath::IsNearlyEqual(DoorOpenFraction, 1.0f);
        SetDoorCollision(!bDoorOpen);
        StopGuestMovement();
        bCameraMoving = false;
        ActiveGrandCamera = NAME_None;
        CameraResetDelay = 1.4f;
    }
}

void AMiloGrandStudioDirector::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);
    const float Dt = FMath::Clamp(SafeFloat(DeltaSeconds, 0.0f), 0.0f, .1f);
    BindRetry -= Dt;
    if (BindRetry <= 0.0f) { BindDirectors(); BindKeyboard(); BindRetry = .8f; }
    if (CanOperate())
    {
        TickDoor(Dt);
        TickGuest(Dt);
        TickCameras(Dt);
    }
    // Existing V18 manual light override may still rotate optics when the old
    // director is stopped; yokes always track their actual lights.
    TickCeiling(Dt);
}

void AMiloGrandStudioDirector::KeyboardDoor() { ToggleGuestDoor(); }
void AMiloGrandStudioDirector::KeyboardEntrance() { PlayGuestEntrance(); }
void AMiloGrandStudioDirector::KeyboardExit() { PlayGuestExit(); }
void AMiloGrandStudioDirector::KeyboardWide() { ResetCameraMove(); }

void AMiloGrandStudioDirector::EndPlay(const EEndPlayReason::Type Reason)
{
    if (IsValid(InputOwner.Get())) DisableInput(InputOwner.Get());
    if (IsValid(LightRig.Get())) RemoveTickPrerequisiteActor(LightRig.Get());
    if (IsValid(Director.Get()))
    {
        Director->OnCameraChanged.RemoveDynamic(this, &AMiloGrandStudioDirector::HandleCameraChanged);
        Director->OnModeChanged.RemoveDynamic(this, &AMiloGrandStudioDirector::HandleModeChanged);
        for (FName Name : CameraKeysAdded)
        {
            const auto* Grand = CameraActors.Find(Name);
            const auto* Registered = Director->Cameras.Find(Name);
            if (Grand && Registered && Grand->Get() == Registered->Get()) Director->Cameras.Remove(Name);
        }
    }
    for (const FDoor& D : Doors)
    {
        if (AStaticMeshActor* A = D.Actor.Get()) A->SetActorTransform(D.Rest);
        if (UStaticMeshComponent* C = D.Mesh.Get())
        {
            C->SetCollisionEnabled(D.RestCollision);
            C->SetCollisionResponseToChannel(ECC_Pawn, D.RestPawnResponse);
        }
    }
    for (const auto& P : CameraRestTransforms)
    {
        const auto* Cam = CameraActors.Find(P.Key);
        if (Cam && IsValid(Cam->Get())) Cam->Get()->SetActorTransform(P.Value);
    }
    for (const FSpin& S : Spins) if (AStaticMeshActor* A = S.Actor.Get()) A->SetActorRotation(S.Rest);
    for (const FYoke& Y : Yokes) if (AStaticMeshActor* A = Y.Actor.Get()) A->SetActorRotation(Y.Rest);
    Super::EndPlay(Reason);
}


bool AMiloGrandStudioDirector::RestorePlatformDoor(bool bOpen)
{
    check(IsInGameThread());
    if (Doors.IsEmpty() || !SwingClear()) { bDoorBlocked = true; return false; }
    DoorGoal = bOpen ? 1.f : 0.f;
    DoorOpenFraction = DoorGoal;
    bDoorOpen = bOpen;
    bDoorMoving = false;
    bDoorBlocked = false;
    ApplyDoorPose();
    SetDoorCollision(!bOpen);
    // Snapshot restore only: no OnGuestDoorSettled, guest entrance, light pulse or camera move.
    return true;
}


void AMiloGrandStudioDirector::StopPlatformVisualMotion()
{
    check(IsInGameThread());
    StopGuestMovement();
    // Freeze in place. Never force a blocked door through a guest or silently move a failed camera later.
    bDoorMoving = false;
    DoorGoal = DoorOpenFraction;
    bDoorOpen = FMath::IsNearlyEqual(DoorOpenFraction,1.f);
    SetDoorCollision(!bDoorOpen);
    bCameraMoving = false;
    ActiveGrandCamera = NAME_None;
    CameraStartDelay = 0.f;
    CameraResetDelay = 0.f;
}
