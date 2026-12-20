// Included inside FStudioV13. Integrated mode never reads local cues or starts local audio.
// File IPC lives in an operator-owned directory (0700/Windows private ACL), not Content.
    bool bPlatformV5=FParse::Param(FCommandLine::Get(),TEXT("VlampiePlatformV5"));
    FString PlatformDirectory,PlatformSession,PlatformEpoch,PlatformCommit,PlatformScene,PlatformHold,PlatformPreview;
    int64 PlatformSequence=0,PlatformGameVersion=-1,PlatformStudioVersion=-1,PlatformLoggedVersion=-1;
    double PlatformExpires=0,PlatformReceived=0,PlatformRead=0,PlatformRevealAt=-100,PlatformSpinAt=0;
    int32 PlatformRound=-1,PlatformGoal=0;
    FDict PlatformPacket,PlatformSnapshot;
    TSet<FString> PlatformSeenCommands;
    TArray<TSharedPtr<FJsonValue>> PlatformCommandReceipts;
    FTransform PlatformBlendFrom,PlatformBlendTo;
    float PlatformFovFrom=64,PlatformFovTo=64,PlatformBlendSeconds=0;
    double PlatformBlendAt=0;
    bool PlatformAwaitingReceipt=false,PlatformError=false;
    FString PlatformNativeBuildHash,PlatformProgrammeSource=TEXT("2d");double PlatformPrivateBroadcastExpires=0;
    TSharedPtr<FVlampiePlatformCaptureV5,ESPMode::ThreadSafe> PlatformCapture;
    FString PlatformSHA256(const TArray<uint8>& Bytes) const{const auto Digest=VlampieSHA256::Digest(Bytes.GetData(),Bytes.Num());return BytesToHex(Digest.data(),32).ToLower();}

    #include "VlampiePlatformControlsV5.inl"
    #include "VlampiePlatformCameraV5.inl"
    #include "VlampiePlatformPreviewV51.inl"
    #include "VlampiePlatformCallV51.inl"
    #include "VlampiePlatformTimelineV51.inl"
    bool ValidatePlatformBroadcast(const FDict& P,const FString& Source,double Now,double& Until) const
    {
        Until=0;if(Source==TEXT("2d"))return true;
        if(Source!=TEXT("3d")||!FParse::Param(FCommandLine::Get(),TEXT("VlampiePrivateBroadcastV5")))return false;
        const FDict* B=nullptr;double V=0,G=0,Expiry=0;FString Id,Show,Engine,Mode;
        if(!P->TryGetObjectField(TEXT("privateBroadcast"),B)||!B||!B->IsValid()||(*B)->Values.Num()!=7||!(*B)->TryGetNumberField(TEXT("version"),V)||V!=1||!(*B)->TryGetStringField(TEXT("id"),Id)||Id.Len()!=36||
          !(*B)->TryGetStringField(TEXT("gameId"),Show)||Show!=P->GetStringField(TEXT("gameId"))||!(*B)->TryGetStringField(TEXT("engineId"),Engine)||Engine!=P->GetStringField(TEXT("engineId"))||!(*B)->TryGetNumberField(TEXT("generation"),G)||G!=P->GetNumberField(TEXT("generation"))||
          !(*B)->TryGetStringField(TEXT("mode"),Mode)||Mode!=TEXT("private-rehearsal")||!(*B)->TryGetNumberField(TEXT("expiresAt"),Expiry)||!FMath::IsFinite(Expiry)||Expiry<=Now*1000.||Expiry>(Now+7200.)*1000.)return false;
        Until=Expiry/1000.;return true;
    }
    bool PlatformCamera(const FString& Name) const
    {return Name==TEXT("wide")||Name==TEXT("host")||Name==TEXT("ball")||Name==TEXT("board")||Name==TEXT("prize")||Name==TEXT("crowd")||Name==TEXT("game")||Name==TEXT("sea")||Name==TEXT("sign");}
    FDict ReadPlatformV5(const FString& Name)
    {
        const FString File=PlatformDirectory/Name;
        const int64 Size=IFileManager::Get().FileSize(*File);
        if(Size<2||Size>65536)return nullptr;
        return ReadData13(File);
    }
    bool InitPlatformV5()
    {
        if(!bPlatformV5)return true;
        if(!FParse::Value(FCommandLine::Get(),TEXT("VlampiePlatformDirectory="),PlatformDirectory)||FPaths::IsRelative(PlatformDirectory))
        {UE_LOG(LogTemp,Error,TEXT("Platform V5 requires a private absolute IPC directory."));return false;}
#if IS_MONOLITHIC
        // The game module is linked into this process, which is not the package bootstrap launcher.
        const FString RuntimeBinary = FPlatformProcess::ExecutablePath();
#else
        const FString RuntimeBinary = FModuleManager::Get().GetModuleFilename(TEXT("DuindorpLive"));
#endif
        TArray<uint8> RuntimeBytes;
        if (RuntimeBinary.IsEmpty() || !FFileHelper::LoadFileToArray(RuntimeBytes, *RuntimeBinary) || RuntimeBytes.IsEmpty())
        {
            UE_LOG(LogTemp, Error, TEXT("Platform V5 could not identify the running studio binary."));
            return false;
        }
        PlatformNativeBuildHash = PlatformSHA256(RuntimeBytes);
        PlatformCapture=FVlampiePlatformCaptureV5::Start(PlatformDirectory,PlatformNativeBuildHash);
        FString CaptureArgument;if(FParse::Value(FCommandLine::Get(),TEXT("VlampiePlatformCaptureDirectory="),CaptureArgument)&&!PlatformCapture)return false;
        if(!InitPlatformPreviewV51())return false;
        InitPlatformCallBubblesV51();
        StopTracks();if(Music.IsValid())Music->Stop();
        UE_LOG(LogTemp,Display,TEXT("Duindorp V22 platform mode: read-only projection; no local audio or local cue transport."));
        return true;
    }
    bool PlatformBinding(const FDict& Packet)
    {
        const FDict Bind=ReadPlatformV5(TEXT("binding-v5.json"));
        if(!Bind||!Packet)return false;
        double V=0,G=0,ExpectedG=0;
        FString Profile,Brand,Show,Environment,Engine,ExpectedShow,ExpectedEnvironment,ExpectedEngine;
        return Packet->TryGetNumberField(TEXT("version"),V)&&V==1&&
            Packet->TryGetStringField(TEXT("profile"),Profile)&&Profile==TEXT("duindorp-v22")&&
            Packet->TryGetStringField(TEXT("brandId"),Brand)&&Brand==TEXT("vlampie")&&
            Packet->TryGetStringField(TEXT("gameId"),Show)&&Bind->TryGetStringField(TEXT("gameId"),ExpectedShow)&&Show==ExpectedShow&&
            Packet->TryGetStringField(TEXT("environment"),Environment)&&Bind->TryGetStringField(TEXT("environment"),ExpectedEnvironment)&&Environment==ExpectedEnvironment&&
            Packet->TryGetStringField(TEXT("engineId"),Engine)&&Bind->TryGetStringField(TEXT("engineId"),ExpectedEngine)&&Engine==ExpectedEngine&&
            Packet->TryGetNumberField(TEXT("generation"),G)&&Bind->TryGetNumberField(TEXT("generation"),ExpectedG)&&G==ExpectedG&&G>=1;
    }
    void PlatformReplyV5(bool Applied)
    {
        if(!PlatformPacket||!PlatformSnapshot)return;
        if(Applied&&PlatformCapture)PlatformCapture->BindAppliedState(PlatformPacket);
        FDict R=MakeShared<FJsonObject>();R->SetNumberField(TEXT("version"),1);
        for(const TCHAR* FieldKey:{TEXT("profile"),TEXT("gameId"),TEXT("environment"),TEXT("engineId"),TEXT("sessionId")})
            R->SetStringField(FieldKey,PlatformPacket->GetStringField(FieldKey));
        R->SetNumberField(TEXT("generation"),PlatformPacket->GetNumberField(TEXT("generation")));
        R->SetNumberField(TEXT("sequence"),double(PlatformSequence));
        R->SetStringField(TEXT("status"),Applied?TEXT("applied"):TEXT("failed"));R->SetNumberField(TEXT("capturedAt"),FMath::FloorToDouble(Time13()*1000.));
        R->SetObjectField(TEXT("appliedVersion"),PlatformSnapshot->GetObjectField(TEXT("version")));
        R->SetArrayField(TEXT("drawn"),PlatformSnapshot->GetArrayField(TEXT("drawn")));
        R->SetField(TEXT("lastNumber"),PlatformSnapshot->Values[TEXT("lastNumber")]);
        R->SetStringField(TEXT("audioOwner"),TEXT("existing-output"));
        if(PlatformCapture)R->SetStringField(TEXT("captureId"),PlatformCapture->GetCaptureId());
        R->SetStringField(TEXT("programmeSource"),PlatformProgrammeSource);R->SetBoolField(TEXT("localAudio"),false);R->SetBoolField(TEXT("programmeConfirmed"),false);
        R->SetArrayField(TEXT("commands"),PlatformCommandReceipts);
        R->SetNumberField(TEXT("controlProtocolVersion"),3);
        R->SetNumberField(TEXT("resultProtocolVersion"),1);R->SetStringField(TEXT("nativeBuildSha256"),PlatformNativeBuildHash);
        TArray<TSharedPtr<FJsonValue>> Moves;for(const TCHAR* Move:{TEXT("grand-opening"),TEXT("grand-intro"),TEXT("grand-finale")}){FDict M=MakeShared<FJsonObject>();M->SetStringField(TEXT("id"),Move);M->SetNumberField(TEXT("durationMs"),PlatformMoveDuration(Move));Moves.Add(MakeShared<FJsonValueObject>(M));}R->SetArrayField(TEXT("supportedMoves"),Moves);
        TArray<TSharedPtr<FJsonValue>> ResultGames;for(const TCHAR* Game:{TEXT("plingo"),TEXT("race"),TEXT("stack"),TEXT("wheel"),TEXT("case"),TEXT("pusher"),TEXT("midnight")})ResultGames.Add(MakeShared<FJsonValueString>(Game));R->SetArrayField(TEXT("supportedResultGames"),ResultGames);
        R->SetObjectField(TEXT("previewState"),PlatformPreviewReceiptV51());R->SetObjectField(TEXT("callVisualState"),PlatformCallReceiptV51());
        const auto Mouth=Host.PlatformMouthReceiptV51();Mouth->SetNumberField(TEXT("audioEnvelopeAgeMs"),FMath::Max(0.,(Time13()-PlatformReceived)*1000.));R->SetObjectField(TEXT("presenterVisualState"),Mouth);
        R->SetObjectField(TEXT("cameraMove"),PlatformMoveReceipt(Time13()));R->SetObjectField(TEXT("resultState"),PlatformResultReceiptV5());
        TArray<TSharedPtr<FJsonValue>> Supported;
        for(const TCHAR* CommandType:{TEXT("camera.prepare"),TEXT("camera.framing"),TEXT("camera.take"),TEXT("camera.reset"),TEXT("camera.move.prepare"),TEXT("camera.move.take"),TEXT("camera.move.pause"),TEXT("camera.move.resume"),TEXT("camera.move.cancel"),TEXT("light.preset"),TEXT("light.intensity"),TEXT("light.pulse"),TEXT("light.mode"),TEXT("actor.action"),TEXT("actor.expression"),TEXT("actor.look"),TEXT("actor.caption"),TEXT("actor.stop"),TEXT("decor.visibility"),TEXT("effect.play"),TEXT("scene.cue")})Supported.Add(MakeShared<FJsonValueString>(CommandType));
        R->SetArrayField(TEXT("supportedFunctions"),Supported);
        FDict CameraState=MakeShared<FJsonObject>();CameraState->SetStringField(TEXT("camera"),Camera22);
        CameraState->SetNumberField(TEXT("fov"),Camera->GetCameraComponent()->FieldOfView);
        const FVector NativePosition=Camera->GetActorLocation();FDict Location=MakeShared<FJsonObject>();
        Location->SetNumberField(TEXT("x"),NativePosition.X);Location->SetNumberField(TEXT("y"),NativePosition.Y);Location->SetNumberField(TEXT("z"),NativePosition.Z);CameraState->SetObjectField(TEXT("position"),Location);
        R->SetObjectField(TEXT("cameraState"),CameraState);
        FString Raw;FJsonSerializer::Serialize(R.ToSharedRef(),TJsonWriterFactory<>::Create(&Raw));
        const FString Tmp=PlatformDirectory/TEXT("response-v5.tmp");
        if(FFileHelper::SaveStringToFile(Raw,*Tmp,FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM))
            IFileManager::Get().Move(*(PlatformDirectory/TEXT("response-v5.json")),*Tmp,true);
        if(Applied&&(PlatformLoggedVersion!=PlatformGameVersion||!PlatformCommandReceipts.IsEmpty()))
        {
            UE_LOG(LogTemp,Display,TEXT("PLATFORMV5 ENGINE_APPLIED seq=%lld game=%lld studio=%lld roundIndex=%d goalIndex=%d balls=%d last=%d source=%s audio=existing-output"),
                (long long)PlatformSequence,(long long)PlatformGameVersion,(long long)PlatformStudioVersion,PlatformRound,PlatformGoal,Balls.Num(),Balls.IsEmpty()?0:Balls.Last(),*PlatformProgrammeSource);
            if(FParse::Param(FCommandLine::Get(),TEXT("VlampiePlatformProof"))&&!FScreenshotRequest::IsScreenshotRequested())
                FScreenshotRequest::RequestScreenshot(PlatformDirectory/FString::Printf(TEXT("native-proof-%lld.png"),(long long)PlatformGameVersion),false,false);
            PlatformLoggedVersion=PlatformGameVersion;
        }
        PlatformAwaitingReceipt=false;
    }
    bool ApplyPlatformProjectionV5(const FDict& P,double Now)
    {
        if(!PlatformBinding(P))return false;
        FString Session,Source;double Seq=0,Expiry=0,Issued=0,BroadcastUntil=0;
        bool Replay=true,Recovery=false;
        const FDict* S=nullptr;
        if(!P->TryGetStringField(TEXT("sessionId"),Session)||Session.Len()!=36||
            !P->TryGetNumberField(TEXT("sequence"),Seq)||Seq<1||Seq!=FMath::FloorToDouble(Seq)||
            !P->TryGetNumberField(TEXT("expiresAt"),Expiry)||Expiry<=Now*1000.||Expiry>(Now+10.)*1000.||
            !P->TryGetNumberField(TEXT("issuedAt"),Issued)||Issued>(Now+1.)*1000.||Issued<(Now-10.)*1000.||
            !P->TryGetBoolField(TEXT("replayAudio"),Replay)||Replay||
            !P->TryGetBoolField(TEXT("recovery"),Recovery)||
            !P->TryGetStringField(TEXT("programmeSource"),Source)||!ValidatePlatformBroadcast(P,Source,Now,BroadcastUntil)||
            !P->TryGetObjectField(TEXT("snapshot"),S)||!S||!S->IsValid())return false;
        const bool NewSession=Session!=PlatformSession;
        if(!NewSession&&Seq<=PlatformSequence)return true;
        double Round=-2,Goal=-1;FString Epoch,Scene,Hold;
        const FDict* Version=nullptr;double GameRev=-1,StudioRev=-1;
        if(!(*S)->TryGetNumberField(TEXT("roundIndex"),Round)||Round< -1||Round>127||Round!=FMath::FloorToDouble(Round)||
            !(*S)->TryGetNumberField(TEXT("goalIndex"),Goal)||Goal<0||Goal>127||Goal!=FMath::FloorToDouble(Goal)||
            !(*S)->TryGetObjectField(TEXT("version"),Version)||!Version||!Version->IsValid()||
            !(*Version)->TryGetNumberField(TEXT("game"),GameRev)||GameRev<PlatformGameVersion||
            !(*Version)->TryGetNumberField(TEXT("studio"),StudioRev)||StudioRev<PlatformStudioVersion||
            !(*S)->TryGetStringField(TEXT("epoch"),Epoch)||Epoch.Len()>100||
            !(*S)->TryGetStringField(TEXT("scene"),Scene)||Scene.Len()>40)return false;
        double PublicRound=0,PublicGoal=0;
        if(Round<0 ? !(*S)->HasTypedField<EJson::Null>(TEXT("round")) :
            !(*S)->TryGetNumberField(TEXT("round"),PublicRound)||PublicRound!=Round+1)return false;
        if(!(*S)->TryGetNumberField(TEXT("goal"),PublicGoal)||PublicGoal!=Goal+1)return false;
        (*S)->TryGetStringField(TEXT("hold"),Hold);
        const TArray<TSharedPtr<FJsonValue>>* Values=nullptr;
        if(!(*S)->TryGetArrayField(TEXT("drawn"),Values)||!Values||Values->Num()>75)return false;
        TArray<int32> Confirmed;
        for(const auto& V:*Values){double N=0;if(!V||!V->TryGetNumber(N)||N<1||N>75||N!=FMath::FloorToDouble(N)||Confirmed.Contains(int32(N)))return false;Confirmed.Add(int32(N));}
        double Last=0;const bool Empty=Confirmed.IsEmpty();
        if(Empty ? !(*S)->HasTypedField<EJson::Null>(TEXT("lastNumber")) :
            !(*S)->TryGetNumberField(TEXT("lastNumber"),Last)||Last!=Confirmed.Last())return false;
        if(Round<0&&!Empty)return false;
        if(!ReadPlatformRig(*S,false)||!ReadPlatformMove(*S,false,Now,false)||!ValidatePlatformCallMagicV51(*S,Now)||!ValidatePlatformResultTimelineV51(*S,P,Now))return false;
        bool HasFrame=false,HasPreviewFrame=false;FVector FrameOffset,PreviewOffset;float FrameAngle=64.f,PreviewAngle=64.f;
        if(!ReadPlatformFraming(*S,TEXT("framing"),HasFrame,FrameOffset,FrameAngle)||!ReadPlatformFraming(*S,TEXT("previewFraming"),HasPreviewFrame,PreviewOffset,PreviewAngle))return false;
        const bool Boundary=NewSession||Epoch!=PlatformEpoch||int32(Round)!=PlatformRound;
        if(!Boundary){if(Confirmed.Num()<Balls.Num())return false;for(int32 I=0;I<Balls.Num();++I)if(Confirmed[I]!=Balls[I])return false;}
        const TArray<TSharedPtr<FJsonValue>>* CheckedCommands=nullptr;
        if(!P->TryGetArrayField(TEXT("commands"),CheckedCommands)||!CheckedCommands||CheckedCommands->Num()>64)return false;
        for(const auto& V:*CheckedCommands)
        {
            const FDict C=V->AsObject();if(!C)return false;
            FString Id,Type;bool Recovered=false;const FDict* Payload=nullptr;
            if(!C->TryGetStringField(TEXT("id"),Id)||Id.Len()!=36||!C->TryGetStringField(TEXT("type"),Type)||
                !C->TryGetBoolField(TEXT("recovered"),Recovered)||!C->TryGetObjectField(TEXT("payload"),Payload)||!Payload||!Payload->IsValid())return false;
            if(!Type.StartsWith(TEXT("camera."))){if(!ValidatePlatformControl(Type,*Payload))return false;continue;}
            if(Type.StartsWith(TEXT("camera.move."))){if(!ValidatePlatformMoveCommand(Type,*Payload))return false;continue;}
            if(Type!=TEXT("camera.prepare")&&Type!=TEXT("camera.framing")&&Type!=TEXT("camera.take")&&Type!=TEXT("camera.reset"))return false;
            if(Type!=TEXT("camera.reset")){bool Has=false;FVector Offset;float Angle=64.f;if(!ReadPlatformFraming(*Payload,TEXT("framing"),Has,Offset,Angle)||(Type==TEXT("camera.framing")&&!Has))return false;FString Cam;if(!(*Payload)->TryGetStringField(TEXT("camera"),Cam)||!PlatformCamera(Cam))return false;}
            if(Type==TEXT("camera.take")){FString Transition;double Ms=0;if(!(*Payload)->TryGetStringField(TEXT("transition"),Transition)||
                !(*Payload)->TryGetNumberField(TEXT("durationMs"),Ms)||Ms<0||Ms>5000||Ms!=FMath::FloorToDouble(Ms)||(Transition!=TEXT("cut")&&Transition!=TEXT("blend")))return false;}
        }
        const FDict* CheckedReveal=nullptr;
        if(P->TryGetObjectField(TEXT("reveal"),CheckedReveal)&&CheckedReveal&&CheckedReveal->IsValid())
        {
            FString RevealId,CommitId;double Number=0;
            if(!(*S)->TryGetStringField(TEXT("commitId"),CommitId)||!(*CheckedReveal)->TryGetStringField(TEXT("commitId"),RevealId)||
                !(*CheckedReveal)->TryGetNumberField(TEXT("number"),Number)||RevealId!=CommitId||Number!=Last||Empty||!Hold.IsEmpty())return false;
        }
        // All validation precedes any actor writes. Recovery never replays ball/audio/effect cues.
        Recovery=Recovery||Boundary||Now-PlatformReceived>2.5;
        if(Boundary)ResetPlatformMoveV5();
        if(NewSession){ClearPlatformResultV5();PlatformPrivateSequence=0;PlatformSeenCommands.Empty();ResetPlatformControlsV5();}
        if(Recovery){PlatformAction.Empty();PlatformEffect.Empty();PlatformManualScene.Empty();PlatformSceneRecovered=true;PlatformRecoverPending=true;PlatformSceneAt=Now-30.;PlatformSceneKey.Empty();}
        ReadPlatformRig(*S,true);ReadPlatformMove(*S,true,Now,Recovery);ApplyPlatformCallMagicV51(*S,Now,Recovery);
        PlatformHasFraming=HasFrame;PlatformFramingOffset=FrameOffset;PlatformFramingFov=FrameAngle;PlatformHasPreviewFraming=HasPreviewFrame;PlatformPreviewOffset=PreviewOffset;PlatformPreviewFov=PreviewAngle;
        PlatformProgrammeSource=Source;PlatformPrivateBroadcastExpires=BroadcastUntil;
        PlatformPacket=P;PlatformSnapshot=*S;PlatformSequence=int64(Seq);PlatformSession=Session;
        PlatformEpoch=Epoch;PlatformRound=int32(Round);PlatformGoal=int32(Goal);PlatformExpires=Expiry/1000.;PlatformReceived=Now;
        PlatformGameVersion=int64(GameRev);PlatformStudioVersion=int64(StudioRev);PlatformScene=Scene;PlatformHold=Hold;
        StopTracks();if(Music.IsValid())Music->Stop();bPlaying=false;Kind.Empty();
        Balls=Confirmed;Before=Balls;if(!Board.Set(Balls,!Recovery)){PlatformError=true;PlatformReplyV5(false);return false;}
        const FDict* Reveal=nullptr;
        FString Commit;(*S)->TryGetStringField(TEXT("commitId"),Commit);
        if(!Recovery&&Hold.IsEmpty()&&P->TryGetObjectField(TEXT("reveal"),Reveal)&&Reveal&&Reveal->IsValid())
        {
            FString RevealId;double Number=0;
            if(!(*Reveal)->TryGetStringField(TEXT("commitId"),RevealId)||!(*Reveal)->TryGetNumberField(TEXT("number"),Number)||RevealId!=Commit||Number!=Last)return false;
            if(Commit!=PlatformCommit)PlatformRevealAt=Now;
        }
        else if(Recovery||!Hold.IsEmpty())PlatformRevealAt=-100;
        PlatformCommit=Commit;
        FString RestoreCamera;if((*S)->TryGetStringField(TEXT("camera"),RestoreCamera)&&PlatformCamera(RestoreCamera))Camera22=RestoreCamera;
        (*S)->TryGetStringField(TEXT("preview"),PlatformPreview);
        PlatformCommandReceipts.Empty();PlatformBlendSeconds=0;
        const TArray<TSharedPtr<FJsonValue>>* Commands=nullptr;
        if(!P->TryGetArrayField(TEXT("commands"),Commands)||!Commands||Commands->Num()>64)return false;
        for(const auto& V:*Commands)
        {
            const FDict C=V->AsObject();if(!C)return false;
            FString Id,Type;bool Recovered=true;
            if(!C->TryGetStringField(TEXT("id"),Id)||!C->TryGetStringField(TEXT("type"),Type)||!C->TryGetBoolField(TEXT("recovered"),Recovered))return false;
            FDict Receipt=MakeShared<FJsonObject>();Receipt->SetStringField(TEXT("id"),Id);
            bool Applied=false;const FDict* Payload=nullptr;
            if(!Recovered&&!PlatformSeenCommands.Contains(Id)&&PlatformSeenCommands.Num()<8192&&C->TryGetObjectField(TEXT("payload"),Payload)&&Payload&&Payload->IsValid())
            {
                FString Want;
                if(Type.StartsWith(TEXT("camera.move.")))Applied=ApplyPlatformMove(Type,*Payload,Id,Now);
                else if((Type==TEXT("camera.prepare")||Type==TEXT("camera.framing"))&&(*Payload)->TryGetStringField(TEXT("camera"),Want)&&PlatformCamera(Want)){PlatformPreview=Want;ReadPlatformFraming(*Payload,TEXT("framing"),PlatformHasPreviewFraming,PlatformPreviewOffset,PlatformPreviewFov);Applied=true;}
                else if(Type==TEXT("camera.reset")){PlatformMoveStatus=TEXT("cancelled");Camera22=TEXT("wide");PlatformHasFraming=false;PlatformFramingOffset=FVector::ZeroVector;View(0);Applied=true;}
                else if(Type==TEXT("camera.take")&&(*Payload)->TryGetStringField(TEXT("camera"),Want)&&PlatformCamera(Want))
                {
                    FString Transition;double Ms=0;
                    if((*Payload)->TryGetStringField(TEXT("transition"),Transition)&&(*Payload)->TryGetNumberField(TEXT("durationMs"),Ms)&&Ms>=0&&Ms<=5000&&(Transition==TEXT("cut")||Transition==TEXT("blend")))
                    {
                        PlatformBlendFrom=Camera->GetActorTransform();PlatformFovFrom=Camera->GetCameraComponent()->FieldOfView;
                        ReadPlatformFraming(*Payload,TEXT("framing"),PlatformHasFraming,PlatformFramingOffset,PlatformFramingFov);
                        PlatformMoveStatus=TEXT("cancelled");Camera22=Want;View(0);PlatformBlendTo=Camera->GetActorTransform();PlatformFovTo=Camera->GetCameraComponent()->FieldOfView;
                        PlatformBlendAt=Now;PlatformBlendSeconds=Transition==TEXT("blend")?float(Ms/1000.):0.f;Applied=true;
                    }
                }
                else Applied=ApplyPlatformControl(Type,*Payload,Now);
            }
            if(Applied)PlatformSeenCommands.Add(Id);
            Receipt->SetStringField(TEXT("status"),Applied?TEXT("applied"):TEXT("failed"));
            if(Applied)Receipt->SetStringField(TEXT("camera"),Camera22);
            PlatformCommandReceipts.Add(MakeShared<FJsonValueObject>(Receipt));
        }
        PlatformAwaitingReceipt=true;PlatformError=false;
        return true;
    }
    void TickPlatformV5(float Dt)
    {
        const double Now=Time13();Global+=Dt;
        if(Now>=PlatformRead){PlatformRead=Now+.014;auto P=ReadPlatformV5(TEXT("platform-v5.json"));if(P&&!ApplyPlatformProjectionV5(P,Now))PlatformError=true;ReadPlatformResultV5(Now);}
        const bool Lost=PlatformExpires<=Now||PlatformError||(PlatformProgrammeSource==TEXT("3d")&&PlatformPrivateBroadcastExpires<=Now);
        const bool Held=Lost||!PlatformHold.IsEmpty();
        if(Held&&PlatformMoveStatus==TEXT("running")){PlatformMovePosition=PlatformMoveTime(Now);PlatformMoveSampleAt=Now;PlatformMoveStatus=TEXT("paused");PlatformMoveRecoveryHold=true;}
        const bool Spin=!Held&&PlatformScene==TEXT("spin");
        if(Spin){if(Transport!=TEXT("platform-spin"))PlatformSpinAt=Now;Transport=TEXT("platform-spin");}
        else Transport=TEXT("platform");
        const float RevealT=!Held&&Now-PlatformRevealAt<3.f?3.5f+float(Now-PlatformRevealAt):10.f;
        const float DrawT=Spin?FMath::Min(3.499f,float(Now-PlatformSpinAt)):RevealT;
        FDict MouthMeta=MakeShared<FJsonObject>();float Open=0;
        const FDict* Audio=nullptr;bool Speaking=false;double Value=0;
        if(!Lost&&(!Held||PlatformHold==TEXT("call"))&&Now-PlatformReceived<=1.5&&PlatformSnapshot&&PlatformSnapshot->TryGetObjectField(TEXT("audio"),Audio)&&Audio&&Audio->IsValid()&&(*Audio)->TryGetBoolField(TEXT("speaking"),Speaking)&&Speaking&&(*Audio)->TryGetNumberField(TEXT("mouth"),Value))Open=FMath::Clamp(float(Value),0.f,1.f);
        PlatformVisualsV5(Now,Held,Lost,Spin,DrawT,Open);
        Draw.Tick(DrawT,Balls.IsEmpty()?0:Balls.Last());
        View(0);
        if(PlatformBlendSeconds>0)
        {
            const float Alpha=FMath::Clamp(float((Now-PlatformBlendAt)/PlatformBlendSeconds),0.f,1.f);
            const float Ease=Ease13(Alpha);FTransform Mixed;Mixed.Blend(PlatformBlendFrom,PlatformBlendTo,Ease);
            Camera->SetActorTransform(Mixed);Camera->GetCameraComponent()->SetFieldOfView(FMath::Lerp(PlatformFovFrom,PlatformFovTo,Ease));
            if(Alpha>=1)PlatformBlendSeconds=0;
        }
        if(auto* H=Cast<AV13Titels>(Player->GetHUD()))
        {
            H->bNood=Lost;H->Boven=TEXT("VLAMPIE’S OUDEJAARSBINGO");
            H->Midden=Balls.IsEmpty()?FString():FString::Printf(TEXT("%c  %d"),TEXT("BINGO")[(Balls.Last()-1)/15],Balls.Last());
            H->Onder=Held?TEXT("Gepauzeerd"):Spin?TEXT("De molen draait"):PlatformCaption;
        }
        TickPlatformResultV5(Dt,Lost);
        TickPlatformPreviewV51(Now,Lost);WritePlatformInventoryV51(Now);
        // Actor-state ACK, separate from a rendered frame, OBS proof or any programme-source change.
        if(PlatformAwaitingReceipt&&!Lost&&PlatformBlendSeconds<=0)PlatformReplyV5(true);
    }
