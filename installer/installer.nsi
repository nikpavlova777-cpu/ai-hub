; Інсталятор Orbita (NSIS)
Unicode true
SetCompressor /SOLID lzma
SetCompressorDictSize 64
RequestExecutionLevel user
ManifestDPIAware true

!define APPNAME "Orbita"
!define OLDNAME "AI Hub"   ; давня назва: папка програми й ярлики старих версій
!define EXENAME "AI Hub.exe"
!ifndef VERSION
  !define VERSION "2.0.0"
!endif
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\AIHub"

Name "${APPNAME}"
OutFile "..\dist\Orbita-Setup-${VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\${OLDNAME}"
InstallDirRegKey HKCU "Software\AIHub" "InstallDir"
BrandingText "${APPNAME} ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APPNAME}"
VIAddVersionKey "FileDescription" "Інсталятор ${APPNAME}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "CompanyName" "${APPNAME}"
VIAddVersionKey "LegalCopyright" "${APPNAME}"

!include "MUI2.nsh"
!include "FileFunc.nsh"
!define MUI_ICON "..\build\icon.ico"
!define MUI_UNICON "..\build\icon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEFINISHPAGE_BITMAP "..\build\installer-side.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "..\build\installer-side.bmp"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "..\build\installer-header.bmp"
!define MUI_WELCOMEPAGE_TITLE "Встановлення ${APPNAME}"
!define MUI_WELCOMEPAGE_TEXT "Orbita — робочий простір команди: GPT, Claude, Gemini та інші моделі через Zemith, командний чат і спільні промпти.$\r$\n$\r$\nНатисніть «Далі», щоб продовжити."
!define MUI_FINISHPAGE_TITLE "Orbita встановлено"
!define MUI_FINISHPAGE_TEXT "Встановлення завершено. Ярлик Orbita додано на робочий стіл і в меню «Пуск».$\r$\n$\r$\nНатисніть «Завершити», щоб закрити це вікно."
!define MUI_FINISHPAGE_BUTTON "Завершити"
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXENAME}"
!define MUI_FINISHPAGE_RUN_TEXT "Запустити Orbita після закриття вікна"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Ukrainian"

Section "Orbita" SecMain
  SectionIn RO
  ; закрити запущену копію, щоб оновити файли
  nsExec::Exec 'taskkill /F /IM "${EXENAME}"'
  Sleep 800
  SetOutPath "$INSTDIR"
  File /r "..\dist\win-unpacked\*.*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"

  ; окремий файл іконки з новою назвою: Windows не візьме стару картинку з кешу
  File "/oname=$INSTDIR\orbita.ico" "..\build\icon.ico"

  ; прибрати ярлики зі старою назвою (і для цього користувача, і спільні)
  Delete "$DESKTOP\${OLDNAME}.lnk"
  Delete "$DESKTOP\${APPNAME}.lnk"
  RMDir /r "$SMPROGRAMS\${OLDNAME}"
  SetShellVarContext all
  Delete "$DESKTOP\${OLDNAME}.lnk"
  RMDir /r "$SMPROGRAMS\${OLDNAME}"
  SetShellVarContext current

  CreateShortcut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\${EXENAME}" "" "$INSTDIR\orbita.ico" 0
  CreateDirectory "$SMPROGRAMS\${APPNAME}"
  CreateShortcut "$SMPROGRAMS\${APPNAME}\${APPNAME}.lnk" "$INSTDIR\${EXENAME}" "" "$INSTDIR\orbita.ico" 0

  ; значок, закріплений на панелі завдань: оновити картинку, не знімаючи закріплення
  StrCpy $0 "$APPDATA\Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar"
  IfFileExists "$0\${OLDNAME}.lnk" 0 +2
    CreateShortcut "$0\${OLDNAME}.lnk" "$INSTDIR\${EXENAME}" "" "$INSTDIR\orbita.ico" 0
  IfFileExists "$0\${APPNAME}.lnk" 0 +2
    CreateShortcut "$0\${APPNAME}.lnk" "$INSTDIR\${EXENAME}" "" "$INSTDIR\orbita.ico" 0

  ; попросити Провідник перемалювати іконки
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  
  CreateShortcut "$SMPROGRAMS\${APPNAME}\Видалити ${APPNAME}.lnk" "$INSTDIR\Uninstall.exe"

  WriteRegStr HKCU "Software\AIHub" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTKEY}" "Publisher" "${APPNAME}"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\orbita.ico"
  WriteRegStr HKCU "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoRepair" 1
SectionEnd

; Тихе оновлення з Orbita: після встановлення запускаємо програму знову
Function .onInstSuccess
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "--force-run" $R1
  IfErrors done
  Exec '"$INSTDIR\${EXENAME}"'
  done:
FunctionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /F /IM "${EXENAME}"'
  Sleep 800
  Delete "$DESKTOP\${APPNAME}.lnk"
  RMDir /r "$SMPROGRAMS\${APPNAME}"
  Delete "$DESKTOP\${OLDNAME}.lnk"
  RMDir /r "$SMPROGRAMS\${OLDNAME}"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "electron.app.AI Hub"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "AI Hub"
  DeleteRegKey HKCU "${UNINSTKEY}"
  DeleteRegKey HKCU "Software\AIHub"
  RMDir /r "$INSTDIR"
SectionEnd
