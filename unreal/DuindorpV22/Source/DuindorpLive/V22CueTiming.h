#pragma once
// Shared, deterministic cue timings. Seconds follow show time, never wall time.
namespace V22CueTiming
{
    inline float Ease(float x)
    {
        if(x<=0.f)return 0.f;
        if(x>=1.f)return 1.f;
        return x*x*(3.f-2.f*x);
    }
    inline float Window(float t,float from,float to,float enter,float exit)
    {
        return Ease((t-from)/enter)*Ease((to-t)/exit);
    }
    inline int ClockSecond(float showTime)
    {
        return (86384+int(showTime>=0.f?showTime:0.f))%86400;
    }
    struct FMonitor
    {
        float BadAt=-1.f;
        float Changed=-1.f;
        bool Failed=false;
        void Observe(float t,bool valid,bool changed)
        {
            if(Failed)return;
            if(valid && changed)Changed=t;
            if(!valid || (Changed>=0.f && t-Changed>=1.15f)){
                if(BadAt<0.f)BadAt=t;
                if(t-BadAt>=.65f || (Changed>=0.f && t-Changed>=1.85f))Failed=true;
            }
            else BadAt=-1.f;
        }
    };
}
