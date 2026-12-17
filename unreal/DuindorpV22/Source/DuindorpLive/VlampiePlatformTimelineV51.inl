// A V5.1 result follows the existing output's server-projected media clock.
// This neither owns audio nor concludes a game/result or resumes any hold.
    bool PlatformV51Packet(const FDict& P) const
    {
        if(!P)return false;FString Show,Origin;
        return P->TryGetStringField(TEXT("gameId"),Show)&&P->TryGetStringField(TEXT("environment"),Origin)&&Origin==TEXT("https://milo-staging.dgwebservices.nl")&&
            (Show==TEXT("d4d434d0-1339-475c-b207-36c41fbbb735")||Show==TEXT("25adab81-caf4-4f25-b6c0-2cc3a30ba93a")||
             Show==TEXT("ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6")||Show==TEXT("fe57ac30-6154-4f65-8c5a-59709715438b")||
             Show==TEXT("6927c706-5b2c-4170-8499-9d9a90af449e")||Show==TEXT("c058d3c9-20ed-4746-80c7-8094a3187733"));
    }
    bool ValidatePlatformResultTimelineV51(const FDict& S,const FDict& P,double Now) const
    {
        if(!S->HasField(TEXT("resultTimeline"))||S->HasTypedField<EJson::Null>(TEXT("resultTimeline")))return true;
        const FDict* T=nullptr;double V=0,Position=0,TimelineDuration=0,At=0;FString Id,Rid,Epoch,Clock;bool Playing=false;
        return PlatformV51Packet(P)&&S->TryGetObjectField(TEXT("resultTimeline"),T)&&T&&T->IsValid()&&(*T)->Values.Num()==9&&
            (*T)->TryGetNumberField(TEXT("version"),V)&&V==1&&(*T)->TryGetStringField(TEXT("presentationId"),Id)&&Id.Len()==36&&
            (*T)->TryGetStringField(TEXT("resultId"),Rid)&&Rid.Len()==36&&(*T)->TryGetStringField(TEXT("epoch"),Epoch)&&Epoch==S->GetStringField(TEXT("epoch"))&&
            (*T)->TryGetStringField(TEXT("clockId"),Clock)&&Clock.Len()==36&&(*T)->TryGetNumberField(TEXT("positionMs"),Position)&&Position>=0&&Position==FMath::FloorToDouble(Position)&&
            (*T)->TryGetNumberField(TEXT("durationMs"),TimelineDuration)&&TimelineDuration>=1000&&TimelineDuration<=112000&&FMath::Fmod(TimelineDuration,1000.)==0&&Position<=TimelineDuration&&
            (*T)->TryGetBoolField(TEXT("playing"),Playing)&&(*T)->TryGetNumberField(TEXT("sampledAt"),At)&&FMath::IsFinite(At)&&At>0&&At<=Now*1000.+200.;
    }
    bool PlatformResultClockV51(double Now,bool Hold,float& Position,bool& Fresh) const
    {
        const FDict* T=nullptr;Fresh=false;
        if(!PlatformV51Packet(PlatformPacket)||!PlatformSnapshot||!PlatformSnapshot->TryGetObjectField(TEXT("resultTimeline"),T)||!T||!T->IsValid())return false;
        if((*T)->GetStringField(TEXT("presentationId"))!=PlatformPreparationId||(*T)->GetStringField(TEXT("resultId"))!=PlatformResultId||(*T)->GetStringField(TEXT("epoch"))!=PlatformEpoch||(*T)->GetNumberField(TEXT("durationMs"))!=double(Count)*1000./30.)return false;
        const double Age=FMath::Max(0.,Now*1000.-(*T)->GetNumberField(TEXT("sampledAt")));
        const bool Playing=(*T)->GetBoolField(TEXT("playing"));Fresh=!Playing||Age<=500.;
        const double Elapsed=(*T)->GetNumberField(TEXT("positionMs"))+(Playing&&!Hold?FMath::Min(Age,500.):0.);
        Position=float(FMath::Min(double(Count-1)/30.,Elapsed/1000.));return true;
    }
