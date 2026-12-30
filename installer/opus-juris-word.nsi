; Opus Juris Word: the installer of the add-in's manifest. For one Windows user,
; no administrator rights, no network, nothing started or stopped.
;
; Compiled by build.js, never by hand: it writes defines.nsh (the version, the
; manifest with a place kept for the machine id on every address of the pane,
; where the exe goes) and passes its path as DEFINES.
;
; What an install does, in this order, so that Word is only told about the
; add-in once everything it needs is on the disk:
;   1. the machine id: the one beside the installed manifest, else the copy
;      that outlives an uninstall, else a new GUID
;   2. the manifest, with that id on every address that loads the pane
;   3. machine.id beside it, and its copy in KEEP_DIR
;   4. the uninstaller
;   5. the registry: Word's developer add-ins value (name and data are the
;      manifest's full path), then the "Installed apps" entry
;
; Three ways it is compiled:
;   (none)              the installer; it writes its own uninstaller
;   MAKE_UNINSTALLER    a program that only writes the uninstaller to
;                       UNINSTALLER_OUT and ends, so that it can be signed
;   UNINSTALLER_FILE    the installer, carrying that (signed) uninstaller
;
; TESTROOT and TESTTAG (both, or neither) make the test build: the folders go
; under TESTROOT and every registry value under
; HKCU\Software\OpusJurisWordInstallerTest\<TESTTAG>, so nothing of the real
; profile or of Word is touched.

Unicode true
ManifestDPIAware true
RequestExecutionLevel user
SetCompressor /SOLID lzma

!ifndef DEFINES
  !error "Run node installer/build.js: it gives this script its settings."
!endif
!include "${DEFINES}"

!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"
!include "StrFunc.nsh"
!ifndef MAKE_UNINSTALLER
  ${StrRep}
!endif

!define PRODUCT "Opus Juris Word"
!define ID_CHARS "0123456789abcdefghijklmnopqrstuvwxyz_-"

!ifdef TESTROOT
  !ifndef TESTTAG
    !error "TESTROOT needs TESTTAG."
  !endif
  !define ROOT "${TESTROOT}"
  !define REG_BASE "Software\OpusJurisWordInstallerTest\${TESTTAG}"
  !define WEF_KEY "${REG_BASE}\WEF\Developer"
  !define UNINST_KEY "${REG_BASE}\Uninstall\${PRODUCT}"
  Name "${PRODUCT} (test build)"
!else
  !ifdef TESTTAG
    !error "TESTTAG needs TESTROOT."
  !endif
  !define ROOT "$LOCALAPPDATA"
  !define WEF_KEY "Software\Microsoft\Office\16.0\WEF\Developer"
  !define UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCT}"
  Name "${PRODUCT}"
!endif

; Where the add-in is installed, and where the copy of the machine id stays
; after an uninstall. Both are in the part of the profile that belongs to this
; computer (it does not travel with a roaming profile, as the registry does).
!define INSTALL_DIR "${ROOT}\${PRODUCT}"
!define KEEP_DIR "${ROOT}\Opus Juris\Word"

OutFile "${OUTFILE}"
InstallDir "${INSTALL_DIR}"
BrandingText " "
ShowInstDetails hide
ShowUninstDetails hide

VIProductVersion "${VERSION4}"
VIAddVersionKey "ProductName" "${PRODUCT}"
VIAddVersionKey "CompanyName" "${PUBLISHER}"
VIAddVersionKey "LegalCopyright" "${PUBLISHER}"
VIAddVersionKey "FileDescription" "${PRODUCT} Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"

!ifndef MAKE_UNINSTALLER
  Var MachineId
  Var FinishText
!endif

!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"

!ifdef MAKE_UNINSTALLER
  SilentInstall silent
!else
  !define MUI_WELCOMEPAGE_TITLE "Install ${PRODUCT}"
  !define MUI_WELCOMEPAGE_TEXT "This adds the Opus Juris group to the Home tab of Word, for your Windows account on this computer.$\r$\n$\r$\nIt needs no administrator rights and installs nothing else. Version ${VERSION}.$\r$\n$\r$\nClick Install to continue."
  !insertmacro MUI_PAGE_WELCOME
  !insertmacro MUI_PAGE_INSTFILES
  !define MUI_FINISHPAGE_NOREBOOTSUPPORT
  !define MUI_FINISHPAGE_TITLE "${PRODUCT} is installed"
  !define MUI_FINISHPAGE_TEXT "$FinishText"
  !insertmacro MUI_PAGE_FINISH
!endif
!ifndef UNINSTALLER_FILE
  !insertmacro MUI_UNPAGE_CONFIRM
  !insertmacro MUI_UNPAGE_INSTFILES
!endif
!insertmacro MUI_LANGUAGE "English"

Function .onInit
  !ifdef MAKE_UNINSTALLER
    WriteUninstaller "${UNINSTALLER_OUT}"
    SetErrorLevel 0
    Quit
  !else
    ; The place is fixed: /D= on the command line does not move it.
    StrCpy $INSTDIR "${INSTALL_DIR}"
  !endif
FunctionEnd

!ifdef MAKE_UNINSTALLER

Section
SectionEnd

!else

!macro Fail WHY
  DetailPrint "${WHY}"
  MessageBox MB_OK|MB_ICONSTOP "${PRODUCT} was not installed.$\r$\n$\r$\n${WHY}" /SD IDOK
  SetErrorLevel 2
  Abort "${WHY}"
!macroend

; In: $0, a file. Out: $1, the machine id in it, or "" when there is no such
; file or what it holds is not an id the pane takes (16 to 128 of A-Z a-z 0-9 _ -).
Function ReadId
  StrCpy $1 ""
  ClearErrors
  FileOpen $2 "$0" r
  IfErrors none
  FileRead $2 $1 200
  FileClose $2
  trim:
    StrCpy $5 $1 1 -1
    StrCmp $5 "$\n" cut
    StrCmp $5 "$\r" cut
    Goto trimmed
  cut:
    StrCpy $1 $1 -1
    Goto trim
  trimmed:
  StrLen $3 $1
  IntCmp $3 16 0 bad 0
  IntCmp $3 128 0 0 bad
  StrCpy $4 0
  each:
    IntCmp $4 $3 good 0 good
    StrCpy $5 $1 1 $4
    StrCpy $6 0
    among:
      StrCpy $7 "${ID_CHARS}" 1 $6
      StrCmp $7 "" bad
      StrCmp $7 $5 found
      IntOp $6 $6 + 1
      Goto among
    found:
    IntOp $4 $4 + 1
    Goto each
  bad:
    StrCpy $1 ""
  good:
  none:
  ClearErrors
FunctionEnd

; In: $0, a file. Writes the machine id in it. The error flag says it failed.
Function WriteId
  ClearErrors
  FileOpen $2 "$0" w
  IfErrors done
  FileWrite $2 "$MachineId"
  FileClose $2
  done:
FunctionEnd

; In: $0, the file to write. The manifest that came in the installer, with the
; machine id in each place kept for it. $1 comes back as the number of lines
; that took the id; the error flag says a file could not be opened.
Function RenderManifest
  StrCpy $1 0
  ClearErrors
  FileOpen $R0 "$PLUGINSDIR\manifest.template.xml" r
  IfErrors done
  FileOpen $R1 "$0" w
  IfErrors 0 lines
    FileClose $R0
    SetErrors
    Goto done
  lines:
    ClearErrors
    FileRead $R0 $R2
    IfErrors end
    ${StrRep} $R3 "$R2" "${TOKEN}" "$MachineId"
    StrCmpS $R3 $R2 +2
      IntOp $1 $1 + 1
    FileWrite $R1 "$R3"
    Goto lines
  end:
  ClearErrors
  FileClose $R0
  FileClose $R1
  done:
FunctionEnd

Section "${PRODUCT}"
  SectionIn RO
  SetDetailsPrint textonly
  DetailPrint "Installing ${PRODUCT}..."
  SetDetailsPrint listonly

  ClearErrors
  CreateDirectory "$INSTDIR"
  ${If} ${Errors}
    !insertmacro Fail "The folder $INSTDIR could not be made."
  ${EndIf}

  ; 1. The machine id. A reinstall, an update and an install after an uninstall
  ;    all keep the one this computer already has, so none of them uses up
  ;    one of the person's two computers.
  StrCpy $0 "$INSTDIR\machine.id"
  Call ReadId
  ${If} $1 == ""
    StrCpy $0 "${KEEP_DIR}\machine.id"
    Call ReadId
  ${EndIf}
  ${If} $1 == ""
    System::Call 'ole32::CoCreateGuid(g .r1)'
    StrCpy $1 $1 36 1
    StrLen $2 $1
    ${If} $2 != 36
      !insertmacro Fail "A machine id could not be made."
    ${EndIf}
    DetailPrint "A new machine id was made for this computer."
  ${Else}
    DetailPrint "This computer keeps its machine id."
  ${EndIf}
  StrCpy $MachineId $1

  ; 2. The manifest: written beside the old one, counted, then put in its place.
  InitPluginsDir
  File "/oname=$PLUGINSDIR\manifest.template.xml" "${TEMPLATE}"
  StrCpy $0 "$INSTDIR\manifest.xml.new"
  Call RenderManifest
  ${If} ${Errors}
    Delete "$INSTDIR\manifest.xml.new"
    !insertmacro Fail "The add-in's manifest could not be written in $INSTDIR."
  ${EndIf}
  ${If} $1 != ${TOKEN_LINES}
    Delete "$INSTDIR\manifest.xml.new"
    !insertmacro Fail "The add-in's manifest did not take the machine id (this installer is damaged)."
  ${EndIf}
  ClearErrors
  Delete "$INSTDIR\manifest.xml"
  Rename "$INSTDIR\manifest.xml.new" "$INSTDIR\manifest.xml"
  ${If} ${Errors}
    Delete "$INSTDIR\manifest.xml.new"
    !insertmacro Fail "The add-in's manifest could not be replaced in $INSTDIR."
  ${EndIf}
  DetailPrint "Manifest: $INSTDIR\manifest.xml"

  ; 3. The id beside the manifest, and the copy an uninstall leaves.
  StrCpy $0 "$INSTDIR\machine.id"
  Call WriteId
  ${If} ${Errors}
    !insertmacro Fail "The machine id could not be kept in $INSTDIR."
  ${EndIf}
  CreateDirectory "${KEEP_DIR}"
  StrCpy $0 "${KEEP_DIR}\machine.id"
  Call WriteId
  ${If} ${Errors}
    DetailPrint "The copy of the machine id in ${KEEP_DIR} could not be written."
    ClearErrors
  ${EndIf}

  ; 4. The uninstaller.
  ClearErrors
  !ifdef UNINSTALLER_FILE
    File "/oname=$INSTDIR\uninstall.exe" "${UNINSTALLER_FILE}"
  !else
    WriteUninstaller "$INSTDIR\uninstall.exe"
  !endif
  ${If} ${Errors}
    !insertmacro Fail "The uninstaller could not be written in $INSTDIR."
  ${EndIf}

  ; 5. Word is told. A value left by an install in another folder is dropped,
  ;    or Word keeps an add-in with no file behind it.
  ReadRegStr $0 HKCU "${UNINST_KEY}" "ManifestPath"
  ${If} $0 != ""
  ${AndIf} $0 != "$INSTDIR\manifest.xml"
    DeleteRegValue HKCU "${WEF_KEY}" "$0"
  ${EndIf}
  ClearErrors
  WriteRegStr HKCU "${WEF_KEY}" "$INSTDIR\manifest.xml" "$INSTDIR\manifest.xml"
  ${If} ${Errors}
    !insertmacro Fail "Word could not be told about the add-in (the registry value could not be written)."
  ${EndIf}

  WriteRegStr HKCU "${UNINST_KEY}" "DisplayName" "${PRODUCT}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINST_KEY}" "Publisher" "${PUBLISHER}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayIcon" "$INSTDIR\uninstall.exe"
  WriteRegStr HKCU "${UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "ManifestPath" "$INSTDIR\manifest.xml"
  WriteRegStr HKCU "${UNINST_KEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKCU "${UNINST_KEY}" "QuietUninstallString" '"$INSTDIR\uninstall.exe" /S'
  WriteRegStr HKCU "${UNINST_KEY}" "URLInfoAbout" "${SUPPORT_URL}"
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${UNINST_KEY}" "EstimatedSize" "$0"

  ; Word reads its add-ins when it starts: one that is open now does not show
  ; the new group until it is closed and opened again. Word is left alone.
  StrCpy $FinishText "Open Word, then click Draft on the Home tab (group Opus Juris) and sign in."
  FindWindow $0 "OpusApp"
  ${If} $0 != 0
    StrCpy $FinishText "Word is open now. Close every Word window and open Word again.$\r$\n$\r$\nThen click Draft on the Home tab (group Opus Juris) and sign in."
  ${EndIf}
  SetDetailsPrint both
  DetailPrint "${PRODUCT} ${VERSION} is installed."
SectionEnd

!endif

!ifndef UNINSTALLER_FILE

; Takes away what the install put: the two registry entries, the manifest, the
; id beside it, itself and the folder. The copy of the machine id in KEEP_DIR
; stays, so that installing again on this computer is not a new computer.
; Only named files are removed: a folder holding anything else is left.
Section "Uninstall"
  ReadRegStr $0 HKCU "${UNINST_KEY}" "ManifestPath"
  ${If} $0 != ""
    DeleteRegValue HKCU "${WEF_KEY}" "$0"
  ${EndIf}
  DeleteRegValue HKCU "${WEF_KEY}" "$INSTDIR\manifest.xml"
  DeleteRegKey HKCU "${UNINST_KEY}"

  Delete "$INSTDIR\manifest.xml"
  Delete "$INSTDIR\manifest.xml.new"
  Delete "$INSTDIR\machine.id"
  Delete "$INSTDIR\uninstall.exe"
  SetOutPath "$TEMP"
  RMDir "$INSTDIR"

  FindWindow $0 "OpusApp"
  ${If} $0 != 0
    MessageBox MB_OK|MB_ICONINFORMATION "${PRODUCT} was removed. Word is open now: the Opus Juris group leaves the Home tab when Word is closed and opened again." /SD IDOK
  ${EndIf}
SectionEnd

!endif
