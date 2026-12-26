#pragma once

#include "CoreMinimal.h"
#include "Dom/JsonObject.h"
#include "Dom/JsonValue.h"
#include "HAL/FileManager.h"
#include "KismetProceduralMeshLibrary.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "ProceduralMeshComponent.h"
#include "VlampieCustomization.h"
#include <initializer_list>

// Local, visual-only overrides. The game never supplies a file name or an asset reference.
namespace VlampieDecor
{
    struct FProp
    {
        FVector Position=FVector::ZeroVector;
        FRotator Rotation=FRotator::ZeroRotator;
        int32 Slot=0;
        double Scale=1.;
        FString Shape;
        FVector Size=FVector::ZeroVector;
        FLinearColor Color=FLinearColor::White;
    };

    struct FDecor
    {
        bool bCustomSign=false;
        FVector Offset=FVector::ZeroVector;
        double Scale=1.;
        TOptional<FLinearColor> Color;
        TArray<FProp> Props;
    };

    inline bool Only(const FJsonObject& Object,std::initializer_list<const TCHAR*> Keys)
    {
        for(const auto& Field:Object.Values)
        {
            bool bKnown=false;
            for(const TCHAR* Key:Keys)
                if(MakeStringView(Field.Key).Equals(Key,ESearchCase::CaseSensitive)){bKnown=true;break;}
            if(!bKnown) return false;
        }
        return true;
    }

    inline bool Number(const FJsonObject& Object,const TCHAR* Key,double Min,double Max,double& Value)
    {
        return Object.HasTypedField<EJson::Number>(Key) && Object.TryGetNumberField(Key,Value) &&
            FMath::IsFinite(Value) && Value>=Min && Value<=Max;
    }

    inline bool Triple(const FJsonObject& Object,const TCHAR* Key,double Min,double Max,FVector& Result)
    {
        const TArray<TSharedPtr<FJsonValue>>* Items=nullptr;
        if(!Object.TryGetArrayField(Key,Items) || !Items || Items->Num()!=3) return false;
        for(int32 Axis=0;Axis<3;++Axis)
        {
            const auto& Item=(*Items)[Axis];
            double Value=0.;
            if(!Item || Item->Type!=EJson::Number || !Item->TryGetNumber(Value) ||
                !FMath::IsFinite(Value) || Value<Min || Value>Max) return false;
            Result[Axis]=Value;
        }
        return true;
    }

    inline bool ReadColor(const FJsonObject& Object,FLinearColor& Result)
    {
        FString Hex;
        if(!Object.HasTypedField<EJson::String>(TEXT("color")) || !Object.TryGetStringField(TEXT("color"),Hex) ||
            Hex.Len()!=7 || Hex[0]!=TEXT('#')) return false;
        for(int32 I=1;I<7;++I) if(!FChar::IsHexDigit(Hex[I])) return false;
        Result=FLinearColor::FromSRGBColor(FColor::FromHex(Hex));
        return true;
    }

    inline bool ParseSign(const FJsonObject& Object,FDecor& Decor)
    {
        if(!Only(Object,{TEXT("custom"),TEXT("offset"),TEXT("scale"),TEXT("color")})) return false;
        if(Object.HasField(TEXT("custom")) && (!Object.HasTypedField<EJson::Boolean>(TEXT("custom")) ||
            !Object.TryGetBoolField(TEXT("custom"),Decor.bCustomSign))) return false;
        if(Object.HasField(TEXT("offset")) && !Triple(Object,TEXT("offset"),-500.,500.,Decor.Offset)) return false;
        if(Object.HasField(TEXT("scale")) && !Number(Object,TEXT("scale"),.25,2.,Decor.Scale)) return false;
        if(Object.HasField(TEXT("color")))
        {
            FLinearColor Color;
            if(!ReadColor(Object,Color)) return false;
            Decor.Color=Color;
        }
        return true;
    }

    inline bool ParseProp(const FJsonObject& Object,FProp& Prop)
    {
        if(!Triple(Object,TEXT("position"),-3000.,3000.,Prop.Position)) return false;
        if(Object.HasField(TEXT("rotation")))
        {
            FVector Angles;
            if(!Triple(Object,TEXT("rotation"),-360.,360.,Angles)) return false;
            Prop.Rotation=FRotator(Angles.X,Angles.Y,Angles.Z);
        }
        if(Object.HasField(TEXT("slot")))
        {
            double Slot=0.;
            if(!Only(Object,{TEXT("slot"),TEXT("position"),TEXT("rotation"),TEXT("scale")}) ||
                !Number(Object,TEXT("slot"),1.,8.,Slot) || Slot!=int32(Slot)) return false;
            Prop.Slot=int32(Slot);
            return !Object.HasField(TEXT("scale")) || Number(Object,TEXT("scale"),.05,5.,Prop.Scale);
        }
        if(!Only(Object,{TEXT("shape"),TEXT("position"),TEXT("rotation"),TEXT("size"),TEXT("color")}) ||
            !Object.HasTypedField<EJson::String>(TEXT("shape")) || !Object.TryGetStringField(TEXT("shape"),Prop.Shape) ||
            !Triple(Object,TEXT("size"),1.,600.,Prop.Size) || !ReadColor(Object,Prop.Color)) return false;
        return Prop.Shape.Equals(TEXT("box"),ESearchCase::CaseSensitive) ||
            Prop.Shape.Equals(TEXT("cylinder"),ESearchCase::CaseSensitive) ||
            Prop.Shape.Equals(TEXT("sphere"),ESearchCase::CaseSensitive);
    }

    inline bool Parse(const FJsonObject& Object,FDecor& Decor)
    {
        double Version=0.;
        if(!Only(Object,{TEXT("version"),TEXT("sign"),TEXT("props")}) ||
            !Number(Object,TEXT("version"),1.,1.,Version)) return false;
        if(Object.HasField(TEXT("sign")))
        {
            const TSharedPtr<FJsonObject>* Sign=nullptr;
            if(!Object.TryGetObjectField(TEXT("sign"),Sign) || !Sign || !Sign->IsValid() ||
                !ParseSign(**Sign,Decor)) return false;
        }
        if(Object.HasField(TEXT("props")))
        {
            const TArray<TSharedPtr<FJsonValue>>* Props=nullptr;
            if(!Object.TryGetArrayField(TEXT("props"),Props) || !Props || Props->Num()>8) return false;
            for(const auto& Item:*Props)
            {
                if(!Item || Item->Type!=EJson::Object || !Item->AsObject().IsValid() ||
                    !ParseProp(*Item->AsObject(),Decor.Props.AddDefaulted_GetRef())) return false;
            }
        }
        return true;
    }

    // One budget for the sign and a separate shared budget for all prop instances.
    struct FMeshBudget
    {
        int64 BytesLeft=12LL*1024*1024;
        int32 TrianglesLeft=500000;

        bool Read(const FString& Path,TArray<uint8>& Bytes)
        {
            if(Path.IsEmpty()) return false;
            TUniquePtr<FArchive> Reader(IFileManager::Get().CreateFileReader(*Path));
            if(!Reader) return false;
            const int64 Size=Reader->TotalSize();
            if(Size<8 || Size>BytesLeft) return false;
            BytesLeft-=Size;
            Bytes.SetNumUninitialized(int32(Size));
            Reader->Serialize(Bytes.GetData(),Size);
            return !Reader->IsError() && Reader->Tell()==Size && Reader->Close();
        }
    };

    // Build an ellipsoid or a closed elliptical cylinder with hard cap edges.
    // Unreal front faces use clockwise winding. Each pole appears only once.
    inline void RoundShape(bool bSphere,const FVector& Radius,TArray<FVector>& Positions,
        TArray<FVector>& Normals,TArray<int32>& Indices)
    {
        constexpr int32 Sides=48;
        const int32 Rings=bSphere?23:2;
        for(int32 Ring=0;Ring<Rings;++Ring)
        {
            const double Latitude=UE_DOUBLE_PI*((Ring+1.)/(Rings+1.)-.5);
            const double R=bSphere?FMath::Cos(Latitude):1.;
            const double Z=bSphere?FMath::Sin(Latitude):(Ring==0?-1.:1.);
            for(int32 Side=0;Side<Sides;++Side)
            {
                const double Angle=2.*UE_DOUBLE_PI*Side/Sides;
                const FVector Unit(R*FMath::Cos(Angle),R*FMath::Sin(Angle),Z);
                Positions.Add(Unit*Radius);
                Normals.Add((FVector(Unit.X,Unit.Y,bSphere?Z:0.)/Radius).GetSafeNormal());
                if(Ring==0) continue;
                const int32 A=(Ring-1)*Sides+Side;
                const int32 B=(Ring-1)*Sides+(Side+1)%Sides;
                UKismetProceduralMeshLibrary::ConvertQuadToTriangles(Indices,A,A+Sides,B+Sides,B);
            }
        }
        for(int32 End=0;End<2;++End)
        {
            const FVector Normal(0.,0.,End?1.:-1.);
            const int32 Pole=Positions.Add(Normal*Radius);
            Normals.Add(Normal);
            int32 Start=End?(Rings-1)*Sides:0;
            if(!bSphere)
            {
                for(int32 Side=0;Side<Sides;++Side)
                {
                    const FVector Point=Positions[Start+Side];
                    Positions.Add(Point);
                    Normals.Add(Normal);
                }
                Start=Pole+1;
            }
            for(int32 Side=0;Side<Sides;++Side)
            {
                const int32 A=Start+Side;
                const int32 B=Start+(Side+1)%Sides;
                Indices.Add(Pole);
                Indices.Add(End?B:A);
                Indices.Add(End?A:B);
            }
        }
    }

    inline bool BuildShape(UProceduralMeshComponent* Mesh,UMaterialInterface* Material,const FProp& Prop)
    {
        TArray<FVector> P,N;
        TArray<int32> I;
        TArray<FVector2D> UV;
        TArray<FProcMeshTangent> Tangents;
        if(Prop.Shape==TEXT("box"))
            UKismetProceduralMeshLibrary::GenerateBoxMesh(Prop.Size*.5,P,I,N,UV,Tangents);
        else
            RoundShape(Prop.Shape==TEXT("sphere"),Prop.Size*.5,P,N,I);
        Mesh->CreateMeshSection(0,P,I,N,UV,TArray<FColor>(),Tangents,false);
        auto* MI=UMaterialInstanceDynamic::Create(Material,Mesh);
        if(!MI) return false;
        MI->SetVectorParameterValue(TEXT("Tint"),Prop.Color);
        MI->SetVectorParameterValue(TEXT("Lamp"),Prop.Color*.05f);
        MI->SetScalarParameterValue(TEXT("Metaal"),.2f);
        MI->SetScalarParameterValue(TEXT("Ruw"),.36f);
        Mesh->SetMaterial(0,MI);
        return true;
    }
}
