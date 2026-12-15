// Included inside FStudioV13 after the platform projection. Existing V22 geometry,
// never a local lottery. Preparation is private and cannot make a mesh visible.
    FDict PlatformPrivateResult;
    FString PlatformResultId,PlatformPreparationId,PlatformPreparationHash,PlatformGeometryHash;
    FString PlatformResultTitle,PlatformResultRule,PlatformResultKind;
    int64 PlatformPrivateSequence=0;
    float PlatformResultTime=0,PlatformResultTotal=0;
    bool PlatformResultLoaded=false,PlatformResultReleased=false,PlatformResultVisible=false;
    void ClearPlatformResultV5()
    {
        for(auto M:Objects)if(M.IsValid())M->DestroyComponent();Objects.Empty();
        Stream.Reset();Data.Empty();PlatformPrivateResult.Reset();PlatformResultId.Empty();PlatformPreparationId.Empty();
        PlatformPreparationHash.Empty();PlatformGeometryHash.Empty();PlatformResultKind.Empty();
        PlatformResultLoaded=false;PlatformResultReleased=false;PlatformResultVisible=false;
        PlatformResultTime=0;PlatformResultTotal=0;Frame=-1;
    }
    bool PlatformGameCapacity(const FString& Game,int32 N) const
    {
        int32 Max=Game==TEXT("race")?12:Game==TEXT("case")?8:Game==TEXT("pusher")?4:Game==TEXT("midnight")?128:
            (Game==TEXT("plingo")||Game==TEXT("stack")||Game==TEXT("wheel"))?6:0;
        return N>=2&&N<=Max;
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
        FString Id,Rid,Game,Epoch,WinnerId,Path,PreparationHash,GeometryHash,ResultShow,ResultProfile;double Round=-2,Goal=-1,Seed=-1,ByteCount=0,Crc=-1,Frames=0,Parts=0,Seconds=0,Total=0;
        const TArray<TSharedPtr<FJsonValue>>* Entrants=nullptr;
        bool Valid=(*Result)->TryGetStringField(TEXT("gameId"),ResultShow)&&ResultShow==P->GetStringField(TEXT("gameId"))&&(*Result)->TryGetStringField(TEXT("profile"),ResultProfile)&&ResultProfile==TEXT("duindorp-v22")&&(*Result)->TryGetStringField(TEXT("id"),Id)&&Id.Len()==36&&(*Result)->TryGetStringField(TEXT("resultId"),Rid)&&Rid.Len()==36&&
            (*Result)->TryGetStringField(TEXT("gameCode"),Game)&&(*Result)->TryGetStringField(TEXT("epoch"),Epoch)&&Epoch==PlatformEpoch&&
            (*Result)->TryGetNumberField(TEXT("roundIndex"),Round)&&Round==PlatformRound&&(*Result)->TryGetNumberField(TEXT("goalIndex"),Goal)&&Goal==PlatformGoal&&
            (*Result)->TryGetNumberField(TEXT("seed"),Seed)&&Seed>=0&&Seed<=4294967295.&&Seed==FMath::FloorToDouble(Seed)&&
            (*Result)->TryGetStringField(TEXT("winnerId"),WinnerId)&&(*Result)->TryGetArrayField(TEXT("entrants"),Entrants)&&Entrants&&PlatformGameCapacity(Game,Entrants->Num())&&
            (*Artifact)->TryGetStringField(TEXT("path"),Path)&&!FPaths::IsRelative(Path)&&(*Artifact)->TryGetStringField(TEXT("preparationHash"),PreparationHash)&&PreparationHash.Len()==64&&
            (*Artifact)->TryGetStringField(TEXT("sha256"),GeometryHash)&&GeometryHash.Len()==64&&(*Artifact)->TryGetNumberField(TEXT("bytes"),ByteCount)&&ByteCount>=40&&ByteCount<=268435456.&&
            (*Artifact)->TryGetNumberField(TEXT("crc32"),Crc)&&Crc>=0&&Crc<=4294967295.&&(*Artifact)->TryGetNumberField(TEXT("frameCount"),Frames)&&Frames>=1&&Frames<=3400&&Frames==FMath::FloorToDouble(Frames)&&
            (*Artifact)->TryGetNumberField(TEXT("objectCount"),Parts)&&Parts>=1&&Parts<=4096&&Parts==FMath::FloorToDouble(Parts)&&
            (*Artifact)->TryGetNumberField(TEXT("durationSeconds"),Seconds)&&Seconds>=30&&Seconds<=90&&(*Artifact)->TryGetNumberField(TEXT("totalSeconds"),Total)&&Total==Seconds+22&&Frames==Total*30;
        FString Full=FPaths::ConvertRelativePathToFull(Path),PrivateRoot=FPaths::ConvertRelativePathToFull(PlatformDirectory)/TEXT("results/");
        FPaths::NormalizeFilename(Full);FPaths::CollapseRelativeDirectories(Full);FPaths::NormalizeFilename(PrivateRoot);
        const double Minimum=Game==TEXT("stack")||Game==TEXT("pusher")?60:Game==TEXT("plingo")||Game==TEXT("race")||Game==TEXT("case")?45:30;
        const double Maximum=Game==TEXT("wheel")||Game==TEXT("race")||Game==TEXT("midnight")?60:90;
        Valid=Valid&&Seconds>=Minimum&&Seconds<=Maximum&&Full.StartsWith(PrivateRoot)&&FPaths::GetCleanFilename(Full)==TEXT("geometry.bin");
        TSet<FString> Seen;int32 Winners=0;
        if(Valid)for(const auto& V:*Entrants){FDict E=V->AsObject();FString EId,Label,TicketText;
            if(!E||!E->TryGetStringField(TEXT("id"),EId)||EId.Len()!=36||Seen.Contains(EId)||!E->TryGetStringField(TEXT("label"),Label)||Label.IsEmpty()||Label.Len()>100||!E->TryGetStringField(TEXT("ticket"),TicketText)||TicketText.Len()>100){Valid=false;break;}
            Seen.Add(EId);if(EId==WinnerId)++Winners;}
        Valid=Valid&&Winners==1;
        if(Valid&&PlatformPreparationId==Id){PlatformPrivateReplyV5(P,PlatformPreparationHash==PreparationHash&&PlatformResultLoaded?TEXT("loaded"):TEXT("failed"));return;}
        TArray<uint8> Geometry;
        if(!Valid||IFileManager::Get().FileSize(*Full)!=int64(ByteCount)||!FFileHelper::LoadFileToArray(Geometry,*Full)||FCrc::MemCrc32(Geometry.GetData(),Geometry.Num())!=uint32(Crc)||!ValidatePlatformGeometryV5(Geometry,int32(Frames),int32(Parts)))
        {PlatformPrivateReplyV5(P,TEXT("failed"));return;}
        ClearPlatformResultV5();Data=MoveTemp(Geometry);
        if(!ReadObjectsData()||!Advance(0)){ClearPlatformResultV5();PlatformPrivateReplyV5(P,TEXT("failed"));return;}
        // Advance(0) is checked but preparation cannot affect the programme camera or reveal the outcome.
        for(auto M:Objects)if(M.IsValid())M->SetVisibility(false);
        PlatformPrivateResult=*Result;PlatformPreparationId=Id;PlatformResultId=Rid;PlatformPreparationHash=PreparationHash;PlatformGeometryHash=GeometryHash;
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
            !(*Result)->TryGetBoolField(TEXT("acknowledged"),Announced)||!Announced||!(*Result)->TryGetBoolField(TEXT("presenting"),Presenting)||!Presenting||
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
        if(Mode==TEXT("restore")||(!PlatformResultReleased&&Mode==TEXT("continue")))PlatformResultTime=PlatformResultTotal-1.f/30.f;
        PlatformResultReleased=true;
        if(!Hold)PlatformResultTime=FMath::Min(PlatformResultTotal-1.f/30.f,PlatformResultTime+Dt);
        const int32 Target=FMath::Clamp(FMath::FloorToInt(PlatformResultTime*30),0,Count-1);
        if(!PlatformResultVisible&&Frame>=0){for(auto M:Objects)if(M.IsValid())M->DestroyComponent();Objects.Empty();Frame=-1;if(!ReadObjectsData())return;}
        if(Target>=Frame&&!Advance(Target)){for(auto M:Objects)if(M.IsValid())M->SetVisibility(false);PlatformResultVisible=false;return;}
        PlatformResultVisible=true;
        if(auto* H=Cast<AV13Titels>(Player->GetHUD())){H->bGroot=false;H->Boven=PlatformResultTitle;H->Midden=PlatformResultTime>=PlatformResultTotal-12?WinnerName:FString(TEXT("De officiële ontknoping"));H->Onder=Hold?FString(TEXT("Gepauzeerd")):PlatformResultRule;}
    }
