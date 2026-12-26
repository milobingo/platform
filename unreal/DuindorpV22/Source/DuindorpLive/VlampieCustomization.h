#pragma once
#include "CoreMinimal.h"
#include "HAL/FileManager.h"
#include "HAL/PlatformProcess.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

// Optional, per-user data. No executable files, URLs, or user-specified paths.
// Files are read at initialization so edits never swap assets during a cue.
namespace VlampieCustom
{
    inline FString Path(const TCHAR* Filename)
    {
#if PLATFORM_WINDOWS
        const FString Name(Filename);
        if(Name.IsEmpty() || Name.Contains(TEXT("..")) || Name.Contains(TEXT("/")) ||
           Name.Contains(TEXT("\\")) || Name.Contains(TEXT(":"))) return FString();
        FString Base(FPlatformProcess::UserSettingsDir());
        if(Base.IsEmpty() || FPaths::IsRelative(Base)) return FString();
        for(const TCHAR* Part : {TEXT("VlampieStudio"), TEXT("StudioCustom"), TEXT("v1"), Filename})
        {
            Base=FPaths::Combine(Base,Part);
            if(IFileManager::Get().IsSymlink(*Base)) return FString();
        }
        return Base;
#else
        return FString();
#endif
    }

    inline TSharedPtr<FJsonObject> ReadJson(const TCHAR* Filename, int32 Limit)
    {
        const FString File=Path(Filename);
        if(File.IsEmpty() || !IFileManager::Get().FileExists(*File)) return nullptr;
        TUniquePtr<FArchive> Reader(IFileManager::Get().CreateFileReader(*File));
        if(!Reader || Reader->TotalSize()<2 || Reader->TotalSize()>Limit) return nullptr;
        TArray<uint8> Bytes;
        Bytes.SetNumUninitialized(static_cast<int32>(Reader->TotalSize()));
        Reader->Serialize(Bytes.GetData(), Bytes.Num());
        if(Reader->IsError() || Bytes.Contains(0)) return nullptr;
        // Limit nesting before the general JSON reader processes local input.
        int32 Level=0;
        bool Quoted=false, Escape=false;
        for(uint8 C : Bytes)
        {
            if(Escape) { Escape=false; continue; }
            if(Quoted && C=='\\') { Escape=true; continue; }
            if(C=='"') { Quoted=!Quoted; continue; }
            if(Quoted) continue;
            if((C=='{' || C=='[') && ++Level>8) return nullptr;
            if((C=='}' || C==']') && --Level<0) return nullptr;
        }
        if(Level!=0 || Quoted) return nullptr;
        FString Text;
        FFileHelper::BufferToString(Text,Bytes.GetData(),Bytes.Num());
        TSharedPtr<FJsonObject> Result;
        const TSharedRef<TJsonReader<>> Json=TJsonReaderFactory<>::Create(Text);
        if(!FJsonSerializer::Deserialize(Json,Result)) return nullptr;
        return Result;
    }

    inline const FString& Title()
    {
        static const FString Value=[]() -> FString
        {
            const TSharedPtr<FJsonObject> Settings=ReadJson(TEXT("Title.json"),1024);
            double Version=0;
            FString Label;
            if(Settings.IsValid() && Settings->Values.Num()==2 &&
               Settings->TryGetNumberField(TEXT("version"),Version) && Version==1 &&
               Settings->TryGetStringField(TEXT("title"),Label) &&
               Label.Len()>0 && Label.Len()<=48 && Label.TrimStartAndEnd()==Label)
            {
                bool Valid=true;
                for(int32 I=0;I<Label.Len();++I)
                {
                    if(Label[I] < 32 || (Label[I]>=127 && Label[I]<=159) ||
                       Label[I]==0x2028 || Label[I]==0x2029) { Valid=false; break; }
                }
                if(Valid) return Label.ToUpper();
            }
            return TEXT("VLAMPIE’S OUDEJAARSBINGO");
        }();
        return Value;
    }
}
