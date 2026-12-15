    // The operator clock is shared by all players. Heartbeat and interpolation
    // use monotonic clocks, never an offset between two computers' wall times.
    FString LiveSession,Vertoning,Preflight,Failed,Camera22,Flight,Transport;
    int64 Ticket=-1,Response=0;
    double Received=0,Feedback=0,SampleAt=0,ReadAt=0;
    float LastT=-1;
    bool V22=false,bQuiet=false,bLiveFinal=false,bReplay=false,bOutage=false,bGap=false;
    FDict Faders;
    TMap<FString,TWeakObjectPtr<UAudioComponent>> Stems;
    void StopTracks()
    {
        for(auto& Pair:Stems)if(Pair.Value.IsValid())Pair.Value->Stop();
        Stems.Empty();bAudio=false;
    }
    void SetMix()
    {
        for(auto& Pair:Stems) if(Pair.Value.IsValid())
        {
            double Level=1;
            if(Faders)Faders->TryGetNumberField(Pair.Key,Level);
            if(bOutage&&Pair.Key==TEXT("beach"))Level=0;
            Pair.Value->SetVolumeMultiplier(FMath::Clamp(float(Level),0.f,1.f));
        }
    }
    bool PathKey(const FString& S) const
    {
        if(S.Len()!=20)return false;
        for(TCHAR Ch:S)if(!FChar::IsHexDigit(Ch))return false;
        return true;
    }
    bool CheckAssets(const FString& K)
    {
        if(!PathKey(K))return false;
        const FString Prefix=Base/K;
        const auto Meta=ReadData13(Prefix+TEXT(".json"));
        const TArray<TSharedPtr<FJsonValue>>* Files=nullptr;
        if(!Meta||!Meta->TryGetArrayField(TEXT("stems"),Files)||!Files)return false;
        IFileManager& IO=IFileManager::Get();
        if(IO.FileSize(*(Prefix+TEXT(".bin")))<16||IO.FileSize(*(Prefix+TEXT(".wav")))<=44)return false;
        for(const auto& V:*Files)
        {
            const FString S=V->AsString();
            if(S!=TEXT("music")&&S!=TEXT("beach")&&S!=TEXT("host")&&S!=TEXT("guest")&&S!=TEXT("crowd")&&S!=TEXT("sfx"))return false;
            if(IO.FileSize(*(Prefix+TEXT(".")+S+TEXT(".wav")))<=44)return false;
        }
        return true;
    }
    bool StartTracks(float T)
    {
        if(bPlatformV5)return false; // The integrated path never owns audio.
        if(bProof)return true;
        const auto& Files=Details->GetArrayField(TEXT("stems"));
        for(const auto& Stem:Files)
        {
            const FString S=Stem->AsString();
            TArray<uint8> Bytes;
            if(!FFileHelper::LoadFileToArray(Bytes,*((Base/Key)+TEXT(".")+S+TEXT(".wav")))||Bytes.Num()<44||
                FMemory::Memcmp(Bytes.GetData()+36,"data",4))return false;
            const int32 Skip=44+FMath::Max(0,FMath::RoundToInt(T*48000.f))*4;
            if(Skip>=Bytes.Num())continue;
            auto* Wave=NewObject<USoundWaveProcedural>();
            Wave->SetSampleRate(48000);Wave->NumChannels=2;
            Wave->Duration=(Bytes.Num()-Skip)/192000.f;
            Wave->bLooping=false;Wave->QueueAudio(Bytes.GetData()+Skip,Bytes.Num()-Skip);
            double Gain=1;
            if(Faders)Faders->TryGetNumberField(S,Gain);
            UAudioComponent* Component=UGameplayStatics::SpawnSound2D(W,Wave,FMath::Max(.0001f,float(Gain)));
            if(Component)Stems.Add(S,Component);
        }
        bAudio=true;return true;
    }
    void Send22(double Now)
    {
        if(Now<Feedback)return;
        Feedback=Now+.15;
        if(!PathKey(LiveSession))return;
        FString Report=FString::Printf(TEXT("{\"session\":\"%s\",\"serial\":%lld,\"play\":\"%s\",\"file\":\"%s\",\"failure\":\"%s\",\"frame\":%d,\"audio\":%d}"),
            *LiveSession,(long long)++Response,*Vertoning,*Preflight,*Failed,Frame,Stems.Num());
        const FString Tmp=Base/TEXT("response22.tmp");
        if(FFileHelper::SaveStringToFile(Report,*Tmp,FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM))
            IFileManager::Get().Move(*(Base/TEXT("response22.json")),*Tmp,true);
    }
    void Fail22()
    {
        Failed=Vertoning;
        UE_LOG(LogTemp,Error,TEXT("V22 load/playback failure: %s"),*Failed);
        Clear();
    }
    void Update22(double Now)
    {
        if(Now<ReadAt)return;
        ReadAt=Now+.014;
        auto V=ReadData13(Base/TEXT("v22.json"));
        if(!V || !V->HasField(TEXT("session")))return;
        const FString Sid=V->GetStringField(TEXT("session"));
        int64 Serial=int64(V->GetNumberField(TEXT("serial")));
        if(Sid==LiveSession&&Ticket==Serial)return;
        if(!PathKey(Sid))return;
        const bool NewSession=Sid!=LiveSession;
        Ticket=Serial;LiveSession=Sid;Received=Now;
        bool On=V->GetStringField(TEXT("output"))==TEXT("unreal");
        const FString Want=On?V->GetStringField(TEXT("file")):FString();
        if(Want!=Preflight||NewSession)Preflight=CheckAssets(Want)?Want:FString();
        Camera22=V->GetStringField(TEXT("camera"));
        Flight=V->GetStringField(TEXT("light"));bQuiet=Flight==TEXT("quiet");
        bOutage=V->GetBoolField(TEXT("outage"));Faders=V->GetObjectField(TEXT("mix"));
        Transport=V->GetStringField(TEXT("transport"));SampleAt=V->GetNumberField(TEXT("time"));
        FString Id=On?V->GetStringField(TEXT("play")):FString();
        if(!Id.IsEmpty()&&!PathKey(Id))return;
        if(NewSession||Id!=Vertoning)
        {
            Clear();Vertoning=Id;Failed.Empty();LastT=-1;bLiveFinal=bReplay=false;Feedback=0;
            if(!Id.IsEmpty())
            {
                auto Q=ReadData13((Base/Id)+TEXT(".cue"));
                if(!Q||!CheckAssets(Q->GetStringField(TEXT("file")))){Fail22();return;}
                bLiveFinal=Q->GetBoolField(TEXT("final"));bReplay=Q->GetBoolField(TEXT("repeat"));
                Load(Q);
                if(!bPlaying){Fail22();return;}
                if(!Advance(0)){Fail22();return;}
                UE_LOG(LogTemp,Display,TEXT("V22 READY %s / %s"),*Kind,*Id);
            }
        }
        if(!bPlaying)
        {
            TArray<int32> Registered;
            for(const auto& VBall:V->GetArrayField(TEXT("balls")))Registered.Add(int32(VBall->AsNumber()));
            if(Registered!=Balls||NewSession||(Id.IsEmpty()&&Before!=Registered))
            {Balls=Registered;Before=Balls;Board.Set(Balls);}
        }
    }
    // Only the offline inspection run accepts numbered still requests.
    int32 Picture22=0;
    void Inspect22()
    {
        if(!FParse::Param(FCommandLine::Get(),TEXT("V22Inspect"))|| FScreenshotRequest::IsScreenshotRequested())return;
        FString Index;
        if(!FFileHelper::LoadFileToString(Index,*(Base/TEXT("inspect22.txt"))))return;
        int32 Want=FCString::Atoi(*Index);
        if(Want==-1){FPlatformMisc::RequestExit(false);return;}
        if(Want<=Picture22 || Want>999)return;
        Picture22=Want;
        UE_LOG(LogTemp,Display,TEXT("V22 INSPECT %03d %s %d | audio %d"),Want,*Kind,Frame,Stems.Num());
        FScreenshotRequest::RequestScreenshot(Base/FString::Printf(TEXT("check%03d.png"),Want),false,false);
    }
    void Tick22(float Dt)
    {
        const double Now=FPlatformTime::Seconds();
        Update22(Now);Send22(Now);
        const bool Lost=Now-Received>1.5;
        const bool Freeze=Lost||Transport!=TEXT("playing");
        const bool Show=bPlaying && !Lost && Transport!=TEXT("emergency");
        const bool Running=Show&&!Freeze;
        if(!Show||Running)Global+=Dt;
        float At=float(SampleAt);
        if(Running)At+=float(FMath::Clamp(Now-Received,0.,.06));
        if(Show && Kind==TEXT("ball") && SampleAt<3.5)At=FMath::Min(At,3.499f);
        if(Show)
        {
            const float Gate=Active->GetNumberField(TEXT("gate"));
            if(bLiveFinal && Gate>=0.f && SampleAt<=Gate && Transport!=TEXT("playing"))At=FMath::Min(At,Gate);
            if(bLiveFinal && Gate>=0.f && SampleAt<Gate)At=FMath::Min(At,Gate);
            At=FMath::Clamp(At,0.f,Length-0.0001f);
            if(At<LastT-.5f)
            {
                StopTracks();Stream.Reset();Frame=-1;
                for(auto& Mesh:Objects)if(Mesh.IsValid())Mesh->DestroyComponent();
                Objects.Empty();Data.Empty();
                if(!ReadObjects()){Fail22();return;}
            }
            else if(Running)At=FMath::Max(At,LastT);
            else if(Frame>FMath::FloorToInt(At*30.f))At=LastT;
            LastT=At;
            if(!Advance(FMath::Clamp(FMath::FloorToInt(At*30.f),0,Count-1))){Fail22();return;}
        }
        if(!Running){if(bAudio)StopTracks();}
        else if(!bAudio&&!StartTracks(At)){Fail22();return;}
        if(Running)SetMix();
        float Clock=Show?At:Global;
        Sign.SetMode(bQuiet?TEXT("steady"):Flight,Clock);
        Licht.Tick(Clock,Kind,Show,At,Length,Duration,Balls.Num(),Sign,bQuiet,bReplay,bLiveFinal);
        Sign.Tick(Clock,Kind,Show,At,Length,Duration);
        const float Yaw=Camera22==TEXT("ball")?-.8f:Camera22==TEXT("prize")?.8f:0.f;
        if(Show)
        {
            Host.Cue(Kind,At,Length,Details,Yaw);
            Host.Pose(At,Pose[0],Pose[1],Pose[2],Pose[3],Pose[4]>.5f,Pose[5]);
            if (Kind==TEXT("ball")&&At>=3.5f)Board.Set(Balls);
            Board.Tick(At,Pose[1]);
            Board.Show22(Kind,At,Length,Active,Winner,bOutage);
            Draw.Tick(Kind==TEXT("ball")?At:10.f,Balls.IsEmpty()?0:Balls.Last());
            View(At);
        }
        else
        {
            Host.Cue(TEXT("idle"),Global,0.f,nullptr);
            Host.Pose(Global,0,0,.26f,0,false,0);Board.Tick(Global,0.f);
            Board.Show22(TEXT(""),0.f,0.f,nullptr,TEXT(""),false);
            const auto& PublicBalls=bPlaying&&Kind==TEXT("ball")&&SampleAt<3.5?Before:Balls;
            Draw.Tick(10.f,PublicBalls.IsEmpty()?0:PublicBalls.Last());
            bool Old=bPlaying;bPlaying=false;View(0);bPlaying=Old;
        }
        if(auto* H=Cast<AV13Titels>(Player->GetHUD()))
        {
            H->bNood=Transport==TEXT("emergency") || !Failed.IsEmpty() || (Lost && !LiveSession.IsEmpty());
            if(!Show)H->Midden.Empty();
        }
        Inspect22();
    }
