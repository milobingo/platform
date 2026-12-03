#pragma once

// Pure native policy, independently compiled by the transport/source checks without Unreal headers.
// This does not claim that the UE actors or renderer have been built or rehearsed.
namespace MiloPlatformPolicy
{
    constexpr bool NeedsLightApplication(bool bRecovery, bool bModeChanged, bool bIntentChanged)
    {
        return bRecovery || bModeChanged || bIntentChanged;
    }
    constexpr bool GuestRouteSucceeded(bool bMoving, bool bExplicitlyCompleted)
    {
        return !bMoving && bExplicitlyCompleted;
    }
    constexpr double MotionDeadline(double Now, double RequestStarted, double ExpiresAtMs,
        double ServerTimeMs, double NativeLimitSeconds)
    {
        // Request start precedes the server timestamp, conservatively including transport time.
        // Leave time for an ACK rather than permitting movement after the actual command expiry.
        const double ServerDeadline = RequestStarted + (ExpiresAtMs - ServerTimeMs) / 1000.0 - .25;
        const double NativeDeadline = Now + NativeLimitSeconds;
        return ServerDeadline < NativeDeadline ? ServerDeadline : NativeDeadline;
    }
    constexpr bool MotionTimedOut(double Now, double Deadline) { return Now >= Deadline; }
}
