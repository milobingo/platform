#include "MiloShowGameMode.h"
#include "MiloShowDirector.h"
#include "Components/InputComponent.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Animation/SkeletalMeshActor.h"
#include "EngineUtils.h"
#include "InputCoreTypes.h"

AMiloShowGameMode::AMiloShowGameMode()
{
    PlayerControllerClass=AMiloShowPlayerController::StaticClass();
    HUDClass=AMiloShowHUD::StaticClass();
    DefaultPawnClass=nullptr;
    bStartPlayersAsSpectators=false;
}
AMiloShowDirector* AMiloShowPlayerController::FindDirector() const
{
   if(!GetWorld()) return nullptr;
   for(TActorIterator<AMiloShowDirector> It(GetWorld());It;++It) return *It;
   return nullptr;
}
void AMiloShowPlayerController::SetupInputComponent()
{
   Super::SetupInputComponent();
   if(!InputComponent) return;
   if (AMiloShowDirector* D = FindDirector()) { if (!D->CanUseStandaloneGameControls()) return; }
   else return;
   bShowMouseCursor=false;
   #define MILO_KEY(Key, Action) InputComponent->BindKey(EKeys::Key,IE_Pressed,this,&AMiloShowPlayerController::Action)
   MILO_KEY(One,CameraWide);MILO_KEY(Two,CameraMilo);MILO_KEY(Three,CameraLeft);
   MILO_KEY(Four,CameraRight);MILO_KEY(Five,CameraMachine);MILO_KEY(Six,CameraBoard);
   MILO_KEY(Seven,FacialBlink);MILO_KEY(Eight,FacialGaze);MILO_KEY(Nine,SpeakVisemes);MILO_KEY(Zero,NeutralFace);
   MILO_KEY(SpaceBar,DrawBall);MILO_KEY(U,UndoBall);MILO_KEY(R,NextRound);MILO_KEY(N,NextCue);
   MILO_KEY(Enter,StartShow);MILO_KEY(P,TogglePause);MILO_KEY(E,StopShow);MILO_KEY(H,Rehearse);
   MILO_KEY(W,Wave);MILO_KEY(T,Talk);MILO_KEY(A,ToggleAuto);MILO_KEY(Tab,ToggleOverlay);
   MILO_KEY(O,CycleAction);MILO_KEY(I,IdleAction);MILO_KEY(D,Dance);MILO_KEY(G,Cheer);
   MILO_KEY(B,Bow);MILO_KEY(Q,Point);MILO_KEY(L,Listen);MILO_KEY(M,Magic);MILO_KEY(C,Clap);
   MILO_KEY(J,Jump);MILO_KEY(Z,TurnLeft);MILO_KEY(Y,TurnRight);MILO_KEY(K,Crouch);MILO_KEY(X,Sit);
   MILO_KEY(Left,MoveLeft);MILO_KEY(Right,MoveRight);MILO_KEY(Up,MoveUpstage);MILO_KEY(Down,MoveDownstage);MILO_KEY(V,StopMovement);
   MILO_KEY(F1,ThemeRoyal);MILO_KEY(F2,ThemeMagic);MILO_KEY(F3,ThemeOcean);MILO_KEY(F4,ThemeFinale);MILO_KEY(F5,ThemeWinter);MILO_KEY(F6,ToggleDesk);MILO_KEY(F7,ToggleMagicProps);MILO_KEY(F8,CycleLightShow);MILO_KEY(F9,ToggleLightChoreography);
   #undef MILO_KEY
}
#define MILO_ACTION(Name,Call) void AMiloShowPlayerController::Name(){if(AMiloShowDirector* D=FindDirector()){if (D->CanUseStandaloneGameControls()) {D->Call;}}}
MILO_ACTION(CameraWide, SwitchCamera(TEXT("Wide")))
MILO_ACTION(CameraMilo, SwitchCamera(TEXT("Milo")))
MILO_ACTION(CameraLeft, SwitchCamera(TEXT("Left")))
MILO_ACTION(CameraRight, SwitchCamera(TEXT("Right")))
MILO_ACTION(CameraMachine, SwitchCamera(TEXT("Machine")))
MILO_ACTION(CameraBoard, SwitchCamera(TEXT("Board")))
MILO_ACTION(DrawBall, DrawNumber())
MILO_ACTION(UndoBall, UndoNumber())
MILO_ACTION(NextRound, NextRound())
MILO_ACTION(NextCue, NextCue())
MILO_ACTION(StartShow, StartShow())
MILO_ACTION(TogglePause, TogglePause())
MILO_ACTION(StopShow, EmergencyStop())
MILO_ACTION(Rehearse, Rehearse())
MILO_ACTION(Wave, PlayMiloActionAuto(TEXT("Wave")))
MILO_ACTION(Talk, PlayMiloActionAuto(TEXT("Talk")))
MILO_ACTION(CycleAction, CycleMiloAction())
MILO_ACTION(IdleAction, StopMiloMovement(true))
MILO_ACTION(Dance, PlayMiloActionAuto(TEXT("Dance")))
MILO_ACTION(Cheer, PlayMiloActionAuto(TEXT("Cheer")))
MILO_ACTION(Bow, PlayMiloActionAuto(TEXT("Bow")))
MILO_ACTION(Point, PlayMiloActionAuto(TEXT("Point")))
MILO_ACTION(Listen, PlayMiloActionAuto(TEXT("Listen")))
MILO_ACTION(Magic, PlayMiloActionAuto(TEXT("Magic")))
MILO_ACTION(Clap, PlayMiloActionAuto(TEXT("Clap")))
MILO_ACTION(Jump, PlayMiloActionAuto(TEXT("Jump")))
MILO_ACTION(Crouch, PlayMiloActionAuto(TEXT("Crouch")))
MILO_ACTION(Sit, PlayMiloActionAuto(TEXT("Sit")))
MILO_ACTION(TurnLeft, PlayMiloActionAuto(TEXT("TurnLeft")))
MILO_ACTION(TurnRight, PlayMiloActionAuto(TEXT("TurnRight")))
MILO_ACTION(StopMovement, StopMiloMovement(true))
MILO_ACTION(FacialBlink, PlayMiloActionAuto(TEXT("FacialBlink")))
MILO_ACTION(FacialGaze, PlayMiloActionAuto(TEXT("FacialGaze")))
MILO_ACTION(SpeakVisemes, PlayMiloActionAuto(TEXT("SpeakVisemes")))
MILO_ACTION(NeutralFace, ResetMiloMorphs())
MILO_ACTION(ToggleAuto, SetAutoDirector(!D->bAutoDirector))
MILO_ACTION(ThemeRoyal, SetTheme(TEXT("RoyalBlue")))
MILO_ACTION(ThemeMagic, SetTheme(TEXT("Magico")))
MILO_ACTION(ThemeOcean, SetTheme(TEXT("Ocean")))
MILO_ACTION(ThemeFinale, SetTheme(TEXT("Finale")))
MILO_ACTION(ThemeWinter, SetTheme(TEXT("Winter")))
MILO_ACTION(ToggleDesk, SetDeskVisible(!D->bDeskVisible))
MILO_ACTION(ToggleMagicProps, SetMagicPropsInHands(!D->bMagicPropsAttached))
MILO_ACTION(CycleLightShow, CycleLightShowPreset())
MILO_ACTION(ToggleLightChoreography, ToggleLightShowChoreography())
#undef MILO_ACTION
void AMiloShowPlayerController::ToggleOverlay()
{ if(AMiloShowDirector* D=FindDirector()) if (D->CanUseStandaloneGameControls()) D->bShowOverlay=!D->bShowOverlay; }
void AMiloShowPlayerController::MoveStageOffset(float SideCm,float FrontCm)
{
    AMiloShowDirector* D=FindDirector();
    if(!D || !D->MiloActor || !D->CanUseStandaloneGameControls()) return;
    // Front is the mascot's calibrated audience-facing direction. Arrow left/right
    // are audience-relative, and Shift requests a running clip instead of walking.
    const FVector Front=FRotator(0,D->MiloModelForwardYaw,0).Vector();
    const FVector AudienceRight(Front.Y,-Front.X,0);
    const FVector Target=D->MiloActor->GetActorLocation()+AudienceRight*SideCm+Front*FrontCm;
    const bool bRun=IsInputKeyDown(EKeys::LeftShift)||IsInputKeyDown(EKeys::RightShift);
    if(D->MoveMiloToStagePosition(Target,bRun?240.0f:115.0f)) D->SwitchCamera(TEXT("Wide"));
}
void AMiloShowPlayerController::MoveLeft(){MoveStageOffset(-120.f,0);}
void AMiloShowPlayerController::MoveRight(){MoveStageOffset(120.f,0);}
void AMiloShowPlayerController::MoveUpstage(){MoveStageOffset(0,-120.f);}
void AMiloShowPlayerController::MoveDownstage(){MoveStageOffset(0,120.f);}

void AMiloShowHUD::DrawHUD()
{
  Super::DrawHUD();
  if(!Canvas||!GetWorld()) return;
  AMiloShowDirector* D=nullptr;
  for(TActorIterator<AMiloShowDirector> It(GetWorld());It;++It){D=*It;break;}
  if(!D)return;
  if(!D->CanUseStandaloneGameControls())
  {
    // Integrated programme picture contains no standalone keyboard/control/debug overlay.
    if (!D->Caption.IsEmpty())
    {
      const float Pad=24.f, H=64.f;
      DrawRect(FLinearColor(.025f,.012f,.055f,.86f),Pad,Canvas->SizeY-H-Pad,Canvas->SizeX-Pad*2,H);
      DrawText(D->Caption.Left(160),FLinearColor(1.f,.82f,.46f),Pad+16,Canvas->SizeY-H-Pad+20,GEngine?GEngine->GetMediumFont():nullptr,1.15f);
    }
    return;
  }
  if(!D->bShowOverlay)return;
  const float S=FMath::Clamp(Canvas->SizeX/1280.f,.65f,1.45f);
  const float X=24*S,Y=24*S, BoxW=465*S, BoxH=173*S;
  const FLinearColor Gold(1.f,.76f,.32f), Muted(.68f,.72f,.89f), White(.96f,.96f,1.f);
  FString Status=TEXT("REPETITIE");
  if(D->Mode==EMiloShowMode::Live) Status=TEXT("LIVE");
  else if(D->Mode==EMiloShowMode::Paused) Status=TEXT("GEPAUZEERD");
  else if(D->Mode==EMiloShowMode::Stopped) Status=TEXT("GESTOPT");
  DrawRect(FLinearColor(.015f,.019f,.055f,.83f),X,Y,BoxW,BoxH);
  DrawRect(Gold,X,Y,3*S,BoxH);
  UFont* Font=GEngine?GEngine->GetSmallFont():nullptr;
  DrawText(TEXT("MILO GRAND STUDIO V2.0"),Gold,X+15*S,Y+10*S,Font,1.35f*S);
  DrawText(FString::Printf(TEXT("%s   |   CAM %s   |   %s"),*Status,*D->ActiveCamera.ToString(),*D->ActiveCue.ToString()),White,X+15*S,Y+36*S,Font,1.10f*S);
  DrawText(FString::Printf(TEXT("Ronde %d / 4   •   %d / 75   •   %s %d"),D->CurrentRound,D->DrawnNumbers.Num(),*D->BingoLetter(D->CurrentNumber),D->CurrentNumber),White,X+15*S,Y+62*S,Font,1.12f*S);
  DrawText(FString::Printf(TEXT("Auto-regie %s    |    Thema %s"),D->bAutoDirector?TEXT("AAN"):TEXT("UIT"),*D->ActiveTheme.ToString()),Muted,X+15*S,Y+89*S,Font,S);
  DrawText(FString::Printf(TEXT("Milo %s%s   |   %d clips"),*D->ActiveAction.ToString(),D->bMiloMoving?TEXT(" • moving"):TEXT(""),D->Animations.Num()),Gold,X+15*S,Y+113*S,Font,S);
  DrawText(TEXT("Grand lichtregie  |  F10 cue / F11 auto / F12 accent"),Muted,X+15*S,Y+137*S,Font,.92f*S);
  const float Bottom=Canvas->SizeY-132*S;
  DrawRect(FLinearColor(.012f,.016f,.04f,.82f),24*S,Bottom,Canvas->SizeX-48*S,112*S);
  DrawText(D->Caption,White,40*S,Bottom+10*S,Font,1.3f*S);
  DrawText(TEXT("1–6 cameras   •   Space bal   •   U undo   •   R ronde   •   N cue   •   W zwaai   •   T praat   •   A auto"),Muted,40*S,Bottom+38*S,Font,0.94f*S);
  DrawText(TEXT("Enter live / P pauze / E stop / H repetitie  •  F1–F5 thema  •  F6 desk  •  F7 props  •  Tab clean feed"),Muted,40*S,Bottom+54*S,Font,.90f*S);
  DrawText(TEXT("Pijltjes lopen  •  Shift+pijltjes rennen  •  V/I rust  •  O wissel clip  •  7/8/9 gezichtdemo  •  0 neutraal"),Muted,40*S,Bottom+72*S,Font,.90f*S);
  DrawText(TEXT("F10 lichtcue  •  F11 auto  •  F12 accent  •  Home deur  •  Insert/End gast  •  PgUp/PgDn camera"),Gold,40*S,Bottom+90*S,Font,.90f*S);
}
