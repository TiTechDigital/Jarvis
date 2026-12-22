Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
Name "Jarvis"
OutFile "${ROOT}/dist/Jarvis-Setup-${VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\Jarvis"
RequestExecutionLevel user
BrandingText "Free and open source"
SetCompressor /SOLID lzma
SetCompressorDictSize 64
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Jarvis"
VIAddVersionKey "FileDescription" "Jarvis Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" ""
!define MUI_ICON "${ROOT}/app/assets/icon.ico"
!define MUI_UNICON "${ROOT}/app/assets/icon.ico"
!define MUI_FINISHPAGE_TITLE "Jarvis is installed"
!define MUI_FINISHPAGE_TEXT "He will ask your name, download his voice and hearing once, and let you sign in to Claude or ChatGPT."
!define MUI_FINISHPAGE_RUN "$INSTDIR\Jarvis.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Start Jarvis now"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!define UN "Software\Microsoft\Windows\CurrentVersion\Uninstall\Jarvis"
Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Jarvis needs 64-bit Windows 10 or 11."
    Abort
  ${EndIf}
FunctionEnd
Section
  nsExec::Exec 'taskkill /IM Jarvis.exe /F'
  Pop $0
  Sleep 600
  RMDir /r "$INSTDIR\resources\app"
  SetOutPath "$INSTDIR"
  File /r "${ROOT}/build/win/*.*"
  WriteUninstaller "$INSTDIR\Uninstall Jarvis.exe"
  CreateShortcut "$SMPROGRAMS\Jarvis.lnk" "$INSTDIR\Jarvis.exe"
  CreateShortcut "$DESKTOP\Jarvis.lnk" "$INSTDIR\Jarvis.exe"
  WriteRegStr HKCU "${UN}" "DisplayName" "Jarvis"
  WriteRegStr HKCU "${UN}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UN}" "DisplayIcon" "$INSTDIR\Jarvis.exe"
  WriteRegStr HKCU "${UN}" "UninstallString" '"$INSTDIR\Uninstall Jarvis.exe"'
  WriteRegDWORD HKCU "${UN}" "NoModify" 1
  WriteRegDWORD HKCU "${UN}" "NoRepair" 1
SectionEnd
Section "Uninstall"
  nsExec::Exec 'taskkill /IM Jarvis.exe /F'
  Pop $0
  Sleep 600
  Delete "$SMPROGRAMS\Jarvis.lnk"
  Delete "$DESKTOP\Jarvis.lnk"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "local.jarvis.assistant"
  MessageBox MB_YESNO|MB_DEFBUTTON2 "Also delete his downloaded voice, hearing and settings? Your notes stay." IDNO keep
  RMDir /r "$APPDATA\Jarvis"
  keep:
  IfFileExists "$INSTDIR\Jarvis.exe" 0 +2
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UN}"
SectionEnd
