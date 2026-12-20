// Included inside FStudioV13 after the platform projection. Existing V22 geometry,
// never a local lottery. Preparation is private and cannot make a mesh visible.
    FDict PlatformPrivateResult;
    FString PlatformResultId,PlatformPreparationId,PlatformPreparationHash,PlatformGeometryHash;
    FString PlatformResultTitle,PlatformResultRule,PlatformResultKind;
    int64 PlatformPrivateSequence=0;
    float PlatformResultTime=0,PlatformResultTotal=0;
    bool PlatformResultLoaded=false,PlatformResultReleased=false,PlatformResultVisible=false,PlatformResultPreparing=false;
    int64 PlatformGeometryBytes=0;uint32 PlatformGeometryCRC=0;int32 PlatformGeometryObjects=0;
    FDict PlatformResultReceiptV5() const
    {
        FDict R=MakeShared<FJsonObject>();R->SetBoolField(TEXT("loaded"),PlatformResultLoaded);R->SetBoolField(TEXT("visible"),PlatformResultVisible);R->SetBoolField(TEXT("released"),PlatformResultReleased);R->SetNumberField(TEXT("frame"),Frame);R->SetNumberField(TEXT("frameCount"),Count);R->SetStringField(TEXT("gameCode"),PlatformResultKind);R->SetStringField(TEXT("presentationId"),PlatformPreparationId);R->SetStringField(TEXT("resultId"),PlatformResultId);R->SetStringField(TEXT("geometrySha256"),PlatformGeometryHash);R->SetStringField(TEXT("preparationHash"),PlatformPreparationHash);R->SetBoolField(TEXT("localAudio"),false);R->SetNumberField(TEXT("positionMs"),double(PlatformResultTime)*1000.);R->SetBoolField(TEXT("finalFrameApplied"),PlatformResultReleased&&Count>0&&Frame==Count-1);float CP=0;bool CF=false;R->SetBoolField(TEXT("externalClockBound"),PlatformResultClockV51(Time13(),false,CP,CF));R->SetBoolField(TEXT("externalClockFresh"),CF);int32 Visible=0;for(auto M:Objects)if(M.IsValid()&&M->IsVisible())++Visible;R->SetNumberField(TEXT("visibleMeshes"),Visible);R->SetNumberField(TEXT("objectCount"),Objects.Num());return R;
    }
    void ClearPlatformResultV5()
    {
        for(auto M:Objects)if(M.IsValid())M->DestroyComponent();Objects.Empty();
        Stream.Reset();Data.Empty();PlatformPrivateResult.Reset();PlatformResultId.Empty();PlatformPreparationId.Empty();
        PlatformPreparationHash.Empty();PlatformGeometryHash.Empty();PlatformResultKind.Empty();
        PlatformResultLoaded=false;PlatformResultReleased=false;PlatformResultVisible=false;PlatformResultPreparing=false;
        PlatformResultTime=0;PlatformResultTotal=0;Frame=-1;
    }
    FString PlatformCanonicalResultHashV5(const FDict& R) const
    {
        FString Raw;auto Writer=TJsonWriterFactory<TCHAR,TCondensedJsonPrintPolicy<TCHAR>>::Create(&Raw);Writer->WriteObjectStart();
        Writer->WriteValue(TEXT("mode"),FString(TEXT("native")));Writer->WriteValue(TEXT("version"),int32(1));
        for(const TCHAR* K:{TEXT("id"),TEXT("profile"),TEXT("gameId"),TEXT("resultId")})Writer->WriteValue(K,R->GetStringField(K));
        Writer->WriteValue(TEXT("roundIndex"),int32(R->GetNumberField(TEXT("roundIndex"))));Writer->WriteValue(TEXT("goalIndex"),int32(R->GetNumberField(TEXT("goalIndex"))));
        for(const TCHAR* K:{TEXT("epoch"),TEXT("gameCode"),TEXT("winnerId")})Writer->WriteValue(K,R->GetStringField(K));
        Writer->WriteValue(TEXT("seed"),int64(R->GetNumberField(TEXT("seed"))));Writer->WriteValue(TEXT("preparedAt"),int64(R->GetNumberField(TEXT("preparedAt"))));Writer->WriteValue(TEXT("durationSeconds"),int32(R->GetNumberField(TEXT("durationSeconds"))));
        Writer->WriteArrayStart(TEXT("entrants"));for(const auto& V:R->GetArrayField(TEXT("entrants"))){const FDict E=V->AsObject();Writer->WriteObjectStart();for(const TCHAR* K:{TEXT("id"),TEXT("label"),TEXT("ticket")})Writer->WriteValue(K,E->GetStringField(K));Writer->WriteObjectEnd();}Writer->WriteArrayEnd();Writer->WriteObjectEnd();Writer->Close();
        FTCHARToUTF8 Utf8(*Raw);TArray<uint8> Bytes;Bytes.Append(reinterpret_cast<const uint8*>(Utf8.Get()),Utf8.Length());return PlatformSHA256(Bytes);
    }
    // The same limits drive the capability receipt and private result validation.
    // Extensions only describe existing V22 geometry playback, never a winner or code to execute.
    struct FPlatformGameRuleV5
    {
        FString Id;
        int32 MinEntrants,MaxEntrants,MinSeconds,MaxSeconds;
    };
    TArray<FPlatformGameRuleV5> PlatformGameRulesV5={
        {TEXT("plingo"),2,6,45,90}, {TEXT("race"),2,12,45,60}, {TEXT("stack"),2,6,60,90},
        {TEXT("wheel"),2,6,30,60}, {TEXT("case"),2,8,45,90}, {TEXT("pusher"),2,4,60,90},
        {TEXT("midnight"),2,128,30,60}
    };
    void InitPlatformGamesV5()
    {
        const FDict Config=VlampieCustom::ReadJson(TEXT("Games.json"),16384);
        const TArray<TSharedPtr<FJsonValue>>* Games=nullptr;
        double Version=0;
        if(!Config||Config->Values.Num()!=2||!Config->HasTypedField(TEXT("version"),EJson::Number)||
            !Config->TryGetNumberField(TEXT("version"),Version)||Version!=1||
            !Config->TryGetArrayField(TEXT("games"),Games)||!Games||Games->Num()>32)return;

        TArray<FPlatformGameRuleV5> Pending=PlatformGameRulesV5;
        for(const auto& Item:*Games)
        {
            const FDict* Entry=nullptr;
            FPlatformGameRuleV5 AddedGame{};
            if(!Item||!Item->TryGetObject(Entry)||!Entry||!Entry->IsValid()||(*Entry)->Values.Num()!=5||
                !(*Entry)->HasTypedField(TEXT("id"),EJson::String)||!(*Entry)->TryGetStringField(TEXT("id"),AddedGame.Id)||
                AddedGame.Id.Len()<2||AddedGame.Id.Len()>24)return;
            for(int32 I=0;I<AddedGame.Id.Len();++I)
            {
                const TCHAR Ch=AddedGame.Id[I];
                if(!(Ch>='a'&&Ch<='z')&&!(I>0&&((Ch>='0'&&Ch<='9')||Ch=='-')))return;
            }
            for(const auto& Existing:Pending)if(Existing.Id==AddedGame.Id)return;
            auto ReadInt=[Entry](const TCHAR* Field,int32 Lower,int32 Upper,int32& Out)
            {
                double Value=0;
                if(!(*Entry)->HasTypedField(Field,EJson::Number)||!(*Entry)->TryGetNumberField(Field,Value)||
                    !FMath::IsFinite(Value)||Value<Lower||Value>Upper||Value!=FMath::FloorToDouble(Value))return false;
                Out=int32(Value);return true;
            };
            if(!ReadInt(TEXT("min"),2,128,AddedGame.MinEntrants)||!ReadInt(TEXT("max"),AddedGame.MinEntrants,128,AddedGame.MaxEntrants)||
                !ReadInt(TEXT("minSeconds"),30,90,AddedGame.MinSeconds)||!ReadInt(TEXT("maxSeconds"),AddedGame.MinSeconds,90,AddedGame.MaxSeconds))return;
            Pending.Add(MoveTemp(AddedGame));
        }
        PlatformGameRulesV5=MoveTemp(Pending);
    }
    bool PlatformGameCapacity(const FString& Game,int32 N,double Seconds) const
    {
        for(const auto& Limits:PlatformGameRulesV5)
            if(Game==Limits.Id)return N>=Limits.MinEntrants&&N<=Limits.MaxEntrants&&Seconds>=Limits.MinSeconds&&Seconds<=Limits.MaxSeconds;
        return false;
    }
    bool ValidatePlatformGeometryV5(const TArray<uint8>& Bytes,int32 ExpectedFrames,int32 ExpectedObjects)
    {
        FMemoryReader Reader(Bytes);bool Bad=false;
        auto Integer=[&](){int32 N=0;if(Reader.Tell()+4>Bytes.Num()){Bad=true;return int32(0);}Reader<<N;return N;};
        auto Floats=[&](int64 CountFloats){if(CountFloats<0||Reader.Tell()+4*CountFloats>Bytes.Num()){Bad=true;return;}
            for(int64 I=0;I<CountFloats;++I){float N=0;Reader<<N;if(!FMath::IsFinite(N)||FMath::Abs(N)>10000000.f){Bad=true;return;}}};
        if(Integer()!=13009||Integer()!=30||Integer()!=ExpectedFrames||Integer()!=ExpectedObjects)return false;
        int64 Vertices=0,Indices=0;
        for(int32 O=0;O<ExpectedObjects&&!Bad;++O)
        {
            int32 V= Integer(),I=Integer();Vertices+=V;Indices+=I;
            if(V<1||V>2000000||I<3||I%3||I>12000000||Vertices>4000000||Indices>16000000)return false;
            Floats(8+6LL*V);if(Bad)return false;
            for(int32 J=0;J<I;++J){int32 Index=Integer();if(Bad||Index<0||Index>=V)return false;}
        }
        for(int32 F=0;F<ExpectedFrames&&!Bad;++F)
        {
            Floats(6);TSet<int32> Seen;
            for(int32 J=0;J<=ExpectedObjects;++J){int32 K=Integer();if(K==-1)break;
                if(Bad||K<0||K>=ExpectedObjects||Seen.Contains(K)||J==ExpectedObjects)return false;
                Seen.Add(K);int32 Show=Integer();if(Show<0||Show>1)return false;if(Show)Floats(10);if(Bad)return false;}
        }
        return !Bad&&!Reader.IsError()&&Reader.Tell()==Bytes.Num();
    }
    void PlatformPrivateReplyV5(const FDict& P,const FString& Status)
    {
        if(!P)return;const FDict* Result=nullptr;const FDict* Artifact=nullptr;
        if(!P->TryGetObjectField(TEXT("privateResult"),Result)||!Result||!Result->IsValid()||
            !P->TryGetObjectField(TEXT("artifact"),Artifact)||!Artifact||!Artifact->IsValid())return;
        FDict R=MakeShared<FJsonObject>();R->SetNumberField(TEXT("version"),1);
        for(const TCHAR* K:{TEXT("profile"),TEXT("gameId"),TEXT("engineId"),TEXT("sessionId")})R->SetStringField(K,P->GetStringField(K));
        R->SetNumberField(TEXT("generation"),P->GetNumberField(TEXT("generation")));R->SetNumberField(TEXT("sequence"),P->GetNumberField(TEXT("sequence")));
        R->SetStringField(TEXT("presentationId"),(*Result)->GetStringField(TEXT("id")));R->SetStringField(TEXT("resultId"),(*Result)->GetStringField(TEXT("resultId")));
        R->SetStringField(TEXT("status"),Status);R->SetStringField(TEXT("preparationHash"),(*Artifact)->GetStringField(TEXT("preparationHash")));
        R->SetStringField(TEXT("geometrySha256"),(*Artifact)->GetStringField(TEXT("sha256")));R->SetNumberField(TEXT("frame"),0);
        R->SetNumberField(TEXT("resultProtocolVersion"),1);R->SetStringField(TEXT("nativeBuildSha256"),PlatformNativeBuildHash);
        R->SetNumberField(TEXT("frameCount"),Count);R->SetNumberField(TEXT("frameRate"),30);
        R->SetBoolField(TEXT("visible"),false);R->SetBoolField(TEXT("localAudio"),false);R->SetBoolField(TEXT("programmeConfirmed"),false);
        FString Raw;FJsonSerializer::Serialize(R.ToSharedRef(),TJsonWriterFactory<>::Create(&Raw));const FString Temp=PlatformDirectory/TEXT("private-result-response-v5.tmp");
        if(FFileHelper::SaveStringToFile(Raw,*Temp,FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM))IFileManager::Get().Move(*(PlatformDirectory/TEXT("private-result-response-v5.json")),*Temp,true);
    }
    void ReadPlatformResultV5(double Now)
    {
        const FDict P=ReadPlatformV5(TEXT("private-result-v5.json"));if(!P||!PlatformBinding(P)||!PlatformSnapshot)return;
        FString Session;double Seq=0,Expiry=0,Issued=0;
        if(!P->TryGetStringField(TEXT("sessionId"),Session)||Session!=PlatformSession||!P->TryGetNumberField(TEXT("sequence"),Seq)||Seq<=PlatformPrivateSequence||Seq!=FMath::FloorToDouble(Seq)||
            !P->TryGetNumberField(TEXT("expiresAt"),Expiry)||Expiry<Now*1000.||Expiry>(Now+10.)*1000.||!P->TryGetNumberField(TEXT("issuedAt"),Issued)||Issued>(Now+1.)*1000.||Issued<(Now-10.)*1000.)return;
        PlatformPrivateSequence=int64(Seq);
        const FDict* Result=nullptr;const FDict* Artifact=nullptr;
        if(!P->TryGetObjectField(TEXT("privateResult"),Result)||!Result||!Result->IsValid()||!P->TryGetObjectField(TEXT("artifact"),Artifact)||!Artifact||!Artifact->IsValid())return;
        FString Id,Rid,Game,Epoch,WinnerId,Path,PreparationHash,GeometryHash,ResultShow,ResultProfile,ResultMode;double ResultVersion=0,Round=-2,Goal=-1,Seed=-1,PreparedAt=-1,ResultSeconds=0,ByteCount=0,Crc=-1,Frames=0,Parts=0,Seconds=0,Total=0;
        const TArray<TSharedPtr<FJsonValue>>* Entrants=nullptr;
        bool Valid=(*Result)->TryGetNumberField(TEXT("version"),ResultVersion)&&ResultVersion==1&&(*Result)->TryGetStringField(TEXT("mode"),ResultMode)&&ResultMode==TEXT("native")&&(*Result)->TryGetStringField(TEXT("gameId"),ResultShow)&&ResultShow==P->GetStringField(TEXT("gameId"))&&(*Result)->TryGetStringField(TEXT("profile"),ResultProfile)&&ResultProfile==TEXT("duindorp-v22")&&(*Result)->TryGetStringField(TEXT("id"),Id)&&Id.Len()==36&&(*Result)->TryGetStringField(TEXT("resultId"),Rid)&&Rid.Len()==36&&
            (*Result)->TryGetStringField(TEXT("gameCode"),Game)&&(*Result)->TryGetStringField(TEXT("epoch"),Epoch)&&Epoch==PlatformEpoch&&
            (*Result)->TryGetNumberField(TEXT("roundIndex"),Round)&&Round==PlatformRound&&(*Result)->TryGetNumberField(TEXT("goalIndex"),Goal)&&Goal==PlatformGoal&&
            (*Result)->TryGetNumberField(TEXT("seed"),Seed)&&Seed>=0&&Seed<=4294967295.&&Seed==FMath::FloorToDouble(Seed)&&
            (*Result)->TryGetNumberField(TEXT("preparedAt"),PreparedAt)&&PreparedAt>=0&&PreparedAt<=9007199254740991.&&PreparedAt==FMath::FloorToDouble(PreparedAt)&&(*Result)->TryGetNumberField(TEXT("durationSeconds"),ResultSeconds)&&ResultSeconds==FMath::FloorToDouble(ResultSeconds)&&
            (*Result)->TryGetStringField(TEXT("winnerId"),WinnerId)&&(*Result)->TryGetArrayField(TEXT("entrants"),Entrants)&&Entrants&&PlatformGameCapacity(Game,Entrants->Num(),ResultSeconds)&&
            (*Artifact)->TryGetStringField(TEXT("path"),Path)&&!FPaths::IsRelative(Path)&&(*Artifact)->TryGetStringField(TEXT("preparationHash"),PreparationHash)&&PreparationHash.Len()==64&&
            (*Artifact)->TryGetStringField(TEXT("sha256"),GeometryHash)&&GeometryHash.Len()==64&&(*Artifact)->TryGetNumberField(TEXT("bytes"),ByteCount)&&ByteCount>=40&&ByteCount<=268435456.&&ByteCount==FMath::FloorToDouble(ByteCount)&&
            (*Artifact)->TryGetNumberField(TEXT("crc32"),Crc)&&Crc>=0&&Crc<=4294967295.&&Crc==FMath::FloorToDouble(Crc)&&(*Artifact)->TryGetNumberField(TEXT("frameCount"),Frames)&&Frames>=1&&Frames<=3400&&Frames==FMath::FloorToDouble(Frames)&&
            (*Artifact)->TryGetNumberField(TEXT("objectCount"),Parts)&&Parts>=1&&Parts<=4096&&Parts==FMath::FloorToDouble(Parts)&&
            (*Artifact)->TryGetNumberField(TEXT("durationSeconds"),Seconds)&&Seconds>=30&&Seconds<=90&&(*Artifact)->TryGetNumberField(TEXT("totalSeconds"),Total)&&Total==Seconds+22&&Frames==Total*30;
        FString Full=FPaths::ConvertRelativePathToFull(Path),PrivateRoot=FPaths::ConvertRelativePathToFull(PlatformDirectory)/TEXT("results/");
        FPaths::NormalizeFilename(Full);FPaths::CollapseRelativeDirectories(Full);FPaths::NormalizeFilename(PrivateRoot);
        Valid=Valid&&Seconds==ResultSeconds&&Full.StartsWith(PrivateRoot)&&FPaths::GetCleanFilename(Full)==TEXT("geometry.bin");
        TSet<FString> Seen;int32 Winners=0;
        if(Valid)for(const auto& V:*Entrants){FDict E=V->AsObject();FString EId,Label,TicketText;
            if(!E||!E->TryGetStringField(TEXT("id"),EId)||EId.Len()!=36||Seen.Contains(EId)||!E->TryGetStringField(TEXT("label"),Label)||Label.IsEmpty()||Label.Len()>100||!E->TryGetStringField(TEXT("ticket"),TicketText)||TicketText.Len()>100){Valid=false;break;}
            Seen.Add(EId);if(EId==WinnerId)++Winners;}
        Valid=Valid&&Winners==1;
        if(Valid)Valid=PlatformCanonicalResultHashV5(*Result)==PreparationHash;
        FString ArtifactWinner,OrderHash,OrderJson=TEXT("[");double ArtifactSeed=-1,WinnerIndex=-1;int32 CanonicalIndex=-1;
        if(Valid)for(int32 I=0;I<Entrants->Num();++I){const FString EId=(*Entrants)[I]->AsObject()->GetStringField(TEXT("id"));if(I)OrderJson+=TEXT(",");OrderJson+=TEXT("\"")+EId+TEXT("\"");if(EId==WinnerId)CanonicalIndex=I;}
        OrderJson+=TEXT("]");FTCHARToUTF8 OrderUtf8(*OrderJson);TArray<uint8> OrderBytes;OrderBytes.Append(reinterpret_cast<const uint8*>(OrderUtf8.Get()),OrderUtf8.Length());
        Valid=Valid&&(*Artifact)->TryGetStringField(TEXT("winnerId"),ArtifactWinner)&&ArtifactWinner==WinnerId&&(*Artifact)->TryGetNumberField(TEXT("seed"),ArtifactSeed)&&ArtifactSeed==Seed&&(*Artifact)->TryGetNumberField(TEXT("winnerIndex"),WinnerIndex)&&WinnerIndex==CanonicalIndex&&(*Artifact)->TryGetStringField(TEXT("entrantOrderHash"),OrderHash)&&OrderHash==PlatformSHA256(OrderBytes);
        if(Valid&&PlatformPreparationId==Id){PlatformPrivateReplyV5(P,PlatformPreparationHash==PreparationHash&&PlatformGeometryHash==GeometryHash&&PlatformGeometryBytes==int64(ByteCount)&&PlatformGeometryCRC==uint32(Crc)&&PlatformGeometryObjects==int32(Parts)&&Count==int32(Frames)&&PlatformResultLoaded?TEXT("loaded"):TEXT("failed"));return;}
        TArray<uint8> Geometry;
        if(!Valid||IFileManager::Get().FileSize(*Full)!=int64(ByteCount)||!FFileHelper::LoadFileToArray(Geometry,*Full)||FCrc::MemCrc32(Geometry.GetData(),Geometry.Num())!=uint32(Crc)||PlatformSHA256(Geometry)!=GeometryHash||!ValidatePlatformGeometryV5(Geometry,int32(Frames),int32(Parts)))
        {PlatformPrivateReplyV5(P,TEXT("failed"));return;}
        ClearPlatformResultV5();Data=MoveTemp(Geometry);
        PlatformResultPreparing=true;const bool Ready=ReadObjectsData()&&Advance(0);PlatformResultPreparing=false;
        if(!Ready){ClearPlatformResultV5();PlatformPrivateReplyV5(P,TEXT("failed"));return;}
        // Advance(0) is checked but preparation cannot affect the programme camera or reveal the outcome.
        for(auto M:Objects)if(M.IsValid())M->SetVisibility(false);
        PlatformPrivateResult=*Result;PlatformPreparationId=Id;PlatformResultId=Rid;PlatformPreparationHash=PreparationHash;PlatformGeometryHash=GeometryHash;
        PlatformGeometryBytes=int64(ByteCount);PlatformGeometryCRC=uint32(Crc);PlatformGeometryObjects=int32(Parts);
        PlatformResultKind=Game;PlatformResultLoaded=true;PlatformResultTotal=float(Total);PlatformResultTime=0;
        (*Artifact)->TryGetStringField(TEXT("title"),PlatformResultTitle);(*Artifact)->TryGetStringField(TEXT("rule"),PlatformResultRule);
        PlatformPrivateReplyV5(P,TEXT("loaded"));
    }
    void TickPlatformResultV5(float Dt,bool Lost)
    {
        if(!PlatformResultLoaded||!PlatformPrivateResult||!PlatformSnapshot)return;
        double Round=-2,Goal=-1;FString Epoch;
        PlatformPrivateResult->TryGetNumberField(TEXT("roundIndex"),Round);PlatformPrivateResult->TryGetNumberField(TEXT("goalIndex"),Goal);PlatformPrivateResult->TryGetStringField(TEXT("epoch"),Epoch);
        if(Round!=PlatformRound||Goal!=PlatformGoal||Epoch!=PlatformEpoch){ClearPlatformResultV5();return;}
        const FDict* Result=nullptr;const FDict* Cue=nullptr;bool Announced=false,Presenting=false;
        if(!PlatformSnapshot->TryGetObjectField(TEXT("result"),Result)||!Result||!Result->IsValid()||
            !(*Result)->TryGetBoolField(TEXT("acknowledged"),Announced)||(!Announced&&!(PlatformV51Packet(PlatformPacket)&&(*Result)->TryGetBoolField(TEXT("presentationAuthorized"),Announced)&&Announced))||!(*Result)->TryGetBoolField(TEXT("presenting"),Presenting)||!Presenting||
            (*Result)->GetStringField(TEXT("id"))!=PlatformResultId||!PlatformPacket->TryGetObjectField(TEXT("resultPresentation"),Cue)||!Cue||!Cue->IsValid())
        {for(auto M:Objects)if(M.IsValid())M->SetVisibility(false);PlatformResultVisible=false;return;}
        const FDict* WinnerObj=nullptr;FString WinnerName,WinnerTicket;
        if(!(*Result)->TryGetObjectField(TEXT("winner"),WinnerObj)||!WinnerObj||!WinnerObj->IsValid())return;
        (*WinnerObj)->TryGetStringField(TEXT("name"),WinnerName);(*WinnerObj)->TryGetStringField(TEXT("ticket"),WinnerTicket);
        const FString WinnerId=PlatformPrivateResult->GetStringField(TEXT("winnerId"));bool SameWinner=false;
        for(const auto& V:PlatformPrivateResult->GetArrayField(TEXT("entrants"))){const FDict E=V->AsObject();if(E->GetStringField(TEXT("id"))==WinnerId)SameWinner=E->GetStringField(TEXT("label"))==WinnerName&&E->GetStringField(TEXT("ticket"))==WinnerTicket;}
        if(!SameWinner){for(auto M:Objects)if(M.IsValid())M->SetVisibility(false);PlatformResultVisible=false;return;}
        FString Id,Rid,Mode;if(!(*Cue)->TryGetStringField(TEXT("id"),Id)||Id!=PlatformPreparationId||!(*Cue)->TryGetStringField(TEXT("resultId"),Rid)||Rid!=PlatformResultId||!(*Cue)->TryGetStringField(TEXT("mode"),Mode)||(Mode!=TEXT("start")&&Mode!=TEXT("continue")&&Mode!=TEXT("restore")))return;
        const bool Hold=Lost||PlatformHold==TEXT("pause")||PlatformHold==TEXT("call")||PlatformHold==TEXT("bingo-window")||PlatformHold==TEXT("cancelled")||PlatformHold==TEXT("ended");
        const bool RestoreEnd=Mode==TEXT("restore")||(!PlatformResultReleased&&Mode==TEXT("continue"));
        float ClockPosition=PlatformResultTime;bool ClockFresh=false;
        const bool ClockBound=PlatformResultClockV51(Time13(),Hold,ClockPosition,ClockFresh);
        // Explicit V51 authorisation without the same output-clock identity
        // cannot fall back to a locally running animation.
        if(PlatformV51Packet(PlatformPacket)&&!ClockBound)return;
        if(ClockBound){if(!Hold&&ClockFresh)PlatformResultTime=FMath::Max(PlatformResultTime,ClockPosition);}
        else if(RestoreEnd)PlatformResultTime=PlatformResultTotal-1.f/30.f;
        PlatformResultReleased=true;
        if(!ClockBound&&!Hold)PlatformResultTime=FMath::Min(PlatformResultTotal-1.f/30.f,PlatformResultTime+Dt);
        const int32 Target=(!ClockBound&&RestoreEnd)||PlatformResultTime>=PlatformResultTotal-1.f/30.f?Count-1:FMath::Clamp(FMath::FloorToInt(PlatformResultTime*30),0,Count-1);
        if(!PlatformResultVisible&&Frame>=0){for(auto M:Objects)if(M.IsValid())M->DestroyComponent();Objects.Empty();Frame=-1;if(!ReadObjectsData())return;}
        if(Target>=Frame&&!Advance(Target)){for(auto M:Objects)if(M.IsValid())M->SetVisibility(false);PlatformResultVisible=false;return;}
        PlatformResultVisible=true;
        if(auto* H=Cast<AV13Titels>(Player->GetHUD())){H->bGroot=false;H->Boven=PlatformResultTitle;H->Midden=(*Result)->GetBoolField(TEXT("acknowledged"))&&PlatformResultTime>=PlatformResultTotal-12?WinnerName:FString(TEXT("De officiële ontknoping"));H->Onder=Hold?FString(TEXT("Gepauzeerd")):PlatformResultRule;}
    }
