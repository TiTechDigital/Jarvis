Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "FileFunc.nsh"
; What people read is TiJarvis. The folder, the program file and the registry key keep the name Jarvis, so an update lands on top of the old version.
Name "TiJarvis"
OutFile "${ROOT}/dist/TiJarvis-Setup-${VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\Jarvis"
RequestExecutionLevel user
BrandingText "Free and open source"
SetCompressor /SOLID lzma
SetCompressorDictSize 64
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "TiJarvis"
VIAddVersionKey "FileDescription" "TiJarvis Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" ""
!define MUI_ICON "${ROOT}/app/assets/icon.ico"
!define MUI_UNICON "${ROOT}/app/assets/icon.ico"
!define MUI_FINISHPAGE_TITLE "TiJarvis is installed"
!define MUI_FINISHPAGE_TEXT "He will ask your name, download his voice and hearing once, and let you sign in to Claude or ChatGPT."
!define MUI_FINISHPAGE_RUN "$INSTDIR\Jarvis.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Start TiJarvis now"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!define UN "Software\Microsoft\Windows\CurrentVersion\Uninstall\Jarvis"
Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "TiJarvis needs 64-bit Windows 10 or 11."
    Abort
  ${EndIf}
FunctionEnd
; /RUN: he started this himself to update, so he is opened again at the end, also when something went wrong.
Function again
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/RUN" $1
  IfErrors +3
  IfFileExists "$INSTDIR\Jarvis.exe" 0 +2
  Exec '"$INSTDIR\Jarvis.exe"'
FunctionEnd
Function .onInstFailed
  Call again
FunctionEnd
Section
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/RUN" $1
  IfErrors +2
  Sleep 2500
  nsExec::Exec 'taskkill /IM Jarvis.exe /F'
  Pop $0
  Sleep 600
  ; Nothing is replaced while a part of him is still closing. Ten seconds at most.
  StrCpy $2 0
  busy:
    IfFileExists "$INSTDIR\Jarvis.exe" 0 closed
    ClearErrors
    FileOpen $1 "$INSTDIR\Jarvis.exe" a
    IfErrors 0 opened
    IntOp $2 $2 + 1
    IntCmp $2 40 closed 0 closed
    Sleep 250
    Goto busy
  opened:
    FileClose $1
  closed:
  RMDir /r "$INSTDIR\resources\app"
  SetOutPath "$INSTDIR"
  File /r "${ROOT}/build/win/*.*"
  WriteUninstaller "$INSTDIR\Uninstall Jarvis.exe"
  Delete "$SMPROGRAMS\Jarvis.lnk"
  Delete "$DESKTOP\Jarvis.lnk"
  CreateShortcut "$SMPROGRAMS\TiJarvis.lnk" "$INSTDIR\Jarvis.exe"
  CreateShortcut "$DESKTOP\TiJarvis.lnk" "$INSTDIR\Jarvis.exe"
  WriteRegStr HKCU "${UN}" "DisplayName" "TiJarvis"
  WriteRegStr HKCU "${UN}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UN}" "DisplayIcon" "$INSTDIR\Jarvis.exe"
  WriteRegStr HKCU "${UN}" "UninstallString" '"$INSTDIR\Uninstall Jarvis.exe"'
  WriteRegDWORD HKCU "${UN}" "NoModify" 1
  WriteRegDWORD HKCU "${UN}" "NoRepair" 1
  Call again
SectionEnd
Section "Uninstall"
  nsExec::Exec 'taskkill /IM Jarvis.exe /F'
  Pop $0
  nsExec::Exec 'schtasks /Delete /TN "TiJarvis wake" /F'
  Pop $0
  Sleep 600
  Delete "$SMPROGRAMS\TiJarvis.lnk"
  Delete "$DESKTOP\TiJarvis.lnk"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "local.jarvis.assistant"
  MessageBox MB_YESNO|MB_DEFBUTTON2 "Also delete his memory, his voice and hearing, and your settings? Your notes stay." IDNO keep
  RMDir /r "$APPDATA\Jarvis"
  keep:
  IfFileExists "$INSTDIR\Jarvis.exe" 0 +2
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UN}"
SectionEnd
