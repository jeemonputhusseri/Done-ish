# Setup Guide - PowerShell Execution Policy Fix

## Problem
If you see this error:
```
npm : File C:\nvm4w\nodejs\npm.ps1 cannot be loaded because running scripts is disabled on this system.
```

This is a PowerShell execution policy restriction on Windows.

## Solutions

### Solution 1: Change Execution Policy (Recommended - Permanent Fix)

**Option A: For Current User Only (Recommended - No Admin Required)**

Open PowerShell and run:
```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

When prompted, type `Y` and press Enter.

**Option B: For All Users (Requires Admin)**

1. Right-click PowerShell and select "Run as Administrator"
2. Run:
```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope LocalMachine
```

When prompted, type `Y` and press Enter.

### Solution 2: Bypass for Current Session Only (Temporary)

Run this in your current PowerShell window:
```powershell
Set-ExecutionPolicy -ExecutionPolicy Bypass -Scope Process
```

Note: This only works for the current PowerShell session. You'll need to run it again if you open a new window.

### Solution 3: Use Command Prompt Instead

If you don't want to change PowerShell settings, use Command Prompt (cmd) instead:

1. Open Command Prompt (cmd.exe)
2. Navigate to your project folder
3. Run `npm install` as normal

### Solution 4: Use PowerShell with Bypass Flag

Run npm commands with the bypass flag:
```powershell
powershell -ExecutionPolicy Bypass -Command "npm install"
```

## After Fixing

Once you've applied one of the solutions above, you can proceed with:

```bash
# In the backend folder
cd backend
npm install
npm start

# In a new terminal, in the frontend folder
cd frontend
npm install
npm start
```

## Execution Policy Levels Explained

- **Restricted**: No scripts can run (default on some systems)
- **RemoteSigned**: Local scripts run, downloaded scripts need to be signed (recommended)
- **Bypass**: All scripts run without restrictions (not recommended for security)
- **Unrestricted**: All scripts run (not recommended for security)

## Verify Your Current Policy

To check your current execution policy:
```powershell
Get-ExecutionPolicy
```

