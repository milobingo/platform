// The real V22 Grand curves, isolated from bPlaying, Kind and standalone show time.
// A prepared move is metadata. Only TAKE/resume commands start time; recovery holds.
    FString PlatformPreviewMoveId,PlatformPreviewMove,PlatformMoveId,PlatformMove,PlatformMoveStatus=TEXT("cancelled");
    double PlatformMoveSampleAt=0;float PlatformMovePosition=0;bool PlatformMoveRecoveryHold=false;
    void ResetPlatformMoveV5(){PlatformPreviewMoveId.Empty();PlatformPreviewMove.Empty();PlatformMoveId.Empty();PlatformMove.Empty();PlatformMoveStatus=TEXT("cancelled");PlatformMovePosition=0;PlatformMoveRecoveryHold=true;}
    int32 PlatformMoveDuration(const FString& Move) const
    {return Move==TEXT("grand-opening")?30000:Move==TEXT("grand-intro")?45000:Move==TEXT("grand-finale")?20000:0;}
    bool ValidatePlatformMoveCommand(const FString& Type,const FDict& P) const
    {
        FString Id,Move;double Ms=0;if(!P->TryGetStringField(TEXT("moveId"),Id)||Id.Len()!=36)return false;
        if(Type==TEXT("camera.move.prepare"))return P->Values.Num()==2&&P->TryGetStringField(TEXT("move"),Move)&&PlatformMoveDuration(Move)>0;
        if(Type==TEXT("camera.move.take"))return P->Values.Num()==3&&P->TryGetStringField(TEXT("move"),Move)&&PlatformMoveDuration(Move)>0&&P->TryGetNumberField(TEXT("durationMs"),Ms)&&Ms==PlatformMoveDuration(Move);
        return (Type==TEXT("camera.move.pause")||Type==TEXT("camera.move.resume")||Type==TEXT("camera.move.cancel"))&&P->Values.Num()==1;
    }
    float PlatformMoveTime(double Now) const
    {
        const bool Running=PlatformMoveStatus==TEXT("running")&&!PlatformMoveRecoveryHold&&PlatformHold.IsEmpty()&&PlatformExpires>Now;
        return FMath::Clamp(PlatformMovePosition+(Running?float(Now-PlatformMoveSampleAt):0.f),0.f,float(PlatformMoveDuration(PlatformMove))/1000.f);
    }
    bool ReadPlatformMove(const FDict& S,bool Apply,double Now,bool Recovery)
    {
        const FDict* Prepared=nullptr;
        if(S->HasField(TEXT("previewMove"))){
            if(S->HasTypedField<EJson::Null>(TEXT("previewMove"))){if(Apply){PlatformPreviewMove.Empty();PlatformPreviewMoveId.Empty();}}
            else {FString Id,Move;double Pos=0,Ms=0;if(!S->TryGetObjectField(TEXT("previewMove"),Prepared)||!Prepared||!Prepared->IsValid()||!(*Prepared)->TryGetStringField(TEXT("id"),Id)||Id.Len()!=36||!(*Prepared)->TryGetStringField(TEXT("move"),Move)||PlatformMoveDuration(Move)==0||!(*Prepared)->TryGetNumberField(TEXT("positionMs"),Pos)||Pos!=0||!(*Prepared)->TryGetNumberField(TEXT("durationMs"),Ms)||Ms!=PlatformMoveDuration(Move))return false;if(Apply){PlatformPreviewMove=Move;PlatformPreviewMoveId=Id;}}
        }
        if(!S->HasField(TEXT("cameraMove")))return true;
        if(S->HasTypedField<EJson::Null>(TEXT("cameraMove"))){if(Apply){PlatformMove.Empty();PlatformMoveId.Empty();PlatformMoveStatus=TEXT("cancelled");PlatformMovePosition=0;}return true;}
        const FDict* M=nullptr;FString Id,Move,Status;double Position=0,DurationMs=0;
        if(!S->TryGetObjectField(TEXT("cameraMove"),M)||!M||!M->IsValid()||!(*M)->TryGetStringField(TEXT("id"),Id)||Id.Len()!=36||!(*M)->TryGetStringField(TEXT("move"),Move)||PlatformMoveDuration(Move)==0||!(*M)->TryGetStringField(TEXT("status"),Status)||
          !(Status==TEXT("running")||Status==TEXT("paused")||Status==TEXT("finished")||Status==TEXT("cancelled"))||!(*M)->TryGetNumberField(TEXT("positionMs"),Position)||!FMath::IsFinite(Position)||Position<0||Position>PlatformMoveDuration(Move)||Position!=FMath::FloorToDouble(Position)||
          !(*M)->TryGetNumberField(TEXT("durationMs"),DurationMs)||DurationMs!=PlatformMoveDuration(Move))return false;
        if(Apply){if(Recovery)PlatformMoveRecoveryHold=true;PlatformMoveId=Id;PlatformMove=Move;PlatformMoveStatus=Status;PlatformMovePosition=float(Position/1000.);PlatformMoveSampleAt=Now;}
        return true;
    }
    bool ApplyPlatformMove(const FString& Type,const FDict& P,const FString&,double Now)
    {
        if(!ValidatePlatformMoveCommand(Type,P))return false;
        const FString MoveId=P->GetStringField(TEXT("moveId"));
        if(Type==TEXT("camera.move.prepare")){PlatformPreviewMoveId=MoveId;PlatformPreviewMove=P->GetStringField(TEXT("move"));return true;}
        if(Type==TEXT("camera.move.take")){if(!PlatformHold.IsEmpty()||PlatformPreviewMoveId!=MoveId||PlatformPreviewMove!=P->GetStringField(TEXT("move")))return false;PlatformMove=P->GetStringField(TEXT("move"));PlatformMoveId=MoveId;PlatformMovePosition=0;PlatformMoveSampleAt=Now;PlatformMoveStatus=TEXT("running");PlatformMoveRecoveryHold=false;PlatformHasFraming=false;return true;}
        if(PlatformMoveId!=MoveId)return false;
        if(Type==TEXT("camera.move.cancel")){PlatformMovePosition=PlatformMoveTime(Now);PlatformMoveStatus=TEXT("cancelled");return true;}
        if(PlatformMove.IsEmpty()||PlatformMoveStatus==TEXT("cancelled")||PlatformMoveStatus==TEXT("finished"))return false;
        PlatformMovePosition=PlatformMoveTime(Now);PlatformMoveSampleAt=Now;
        if(Type==TEXT("camera.move.pause")){PlatformMoveStatus=TEXT("paused");return true;}
        if(!PlatformHold.IsEmpty())return false;
        PlatformMoveStatus=TEXT("running");PlatformMoveRecoveryHold=false;return true;
    }
    bool PlatformGrandPose(float T,FVector& P,FVector& A,float& Fov) const
    {if(PlatformMoveStatus==TEXT("cancelled"))return false;return PlatformGrandPoseFor(PlatformMove,T,P,A,Fov);}
    bool PlatformGrandPoseFor(const FString& Move,float T,FVector& P,FVector& A,float& Fov) const
    {
        if(Move.IsEmpty())return false;
        auto Wide=[&](){P=FVector(-1510.,38.*FMath::Sin(T*.22f),365.);A=FVector(95.,0.,315.);Fov=64.f;};
        auto HostShot=[&](){P=FVector(-732.,-76.+27.*FMath::Sin(.4*T),223.);A=FVector(60.,-52.,186.);Fov=20;};
        auto Prize=[&](){P=FVector(-809.,192.+48.*FMath::Sin(.4*T),301.);A=FVector(-175.,371.,178.);Fov=49;};
        auto SignShot=[&](){P=FVector(-487.,-65.+5.*T,634.);A=FVector(854.,0.,698.);Fov=61;};
        auto Sea=[&](){P=FVector(-212.,-320.+70.*FMath::Sin(.24*T),360.);A=FVector(578.,-312.,360.);Fov=52;};
        Wide();
        if(Move==TEXT("grand-opening")){if(T<4)Sea();else if(T<9){P=FVector(-1288.,-210.+47.*(T-4),314.+36.*(T-4));A=FVector(712.,-165.,500.);Fov=46;}else if(T<14){Wide();P.Y=-300.+60.*(T-9);P.Z+=45.*(14-T);}else if(T<19){SignShot();Fov=66-6*Ease13((T-14)/3.8f);}else if(T<26)HostShot();else{Wide();P.Y=-110.;Fov=57;}}
        else if(Move==TEXT("grand-intro")){if(T>=7&&T<15){P.Z=381.+22.*(T-7);A.Z=522.;}if(T>=15&&T<24)Sea();if(T>=24&&T<34)Prize();if(T>=41)HostShot();}
        else if(Move==TEXT("grand-finale")){if(T>=3&&T<8)Prize();if(T>=8&&T<9.5f){P=FVector(-640.,40.,278.);A=FVector(40.,-838.,285.);Fov=45;}if(T>=12)SignShot();}
        return true;
    }
    FDict PlatformMoveReceipt(double Now) const
    {
        FDict M=MakeShared<FJsonObject>();M->SetStringField(TEXT("id"),PlatformMoveId);M->SetStringField(TEXT("move"),PlatformMove);const float Pos=PlatformMoveTime(Now);
        M->SetStringField(TEXT("status"),PlatformMoveRecoveryHold&&PlatformMoveStatus==TEXT("running")?TEXT("paused"):Pos>=PlatformMoveDuration(PlatformMove)/1000.f&&PlatformMoveStatus==TEXT("running")?TEXT("finished"):PlatformMoveStatus);
        M->SetNumberField(TEXT("positionMs"),FMath::RoundToInt(Pos*1000));M->SetNumberField(TEXT("durationMs"),PlatformMoveDuration(PlatformMove));M->SetStringField(TEXT("previewMove"),PlatformPreviewMove);M->SetStringField(TEXT("previewMoveId"),PlatformPreviewMoveId);return M;
    }
