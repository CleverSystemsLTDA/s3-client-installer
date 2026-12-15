# Instalador mínimo de teste: usa o ponte.nsh de verdade, com os mesmos customInit e
# customInstall, mas sem instalar o Electron. A seção "instala" só anota ELECTRON_SEGUE.
# Compile com /DPROJECT_DIR=... /DNSIS_TEMPLATES=... /DPLUGINS=... /DVERSION=2.6.4-beta /DPONTE_RAIZ=...
Unicode true
Name "ponte-teste"
RequestExecutionLevel user
SilentInstall silent
!define PRODUCT_NAME "s3client"

!addincludedir "${NSIS_TEMPLATES}\include"
!addplugindir /x86-unicode "${PLUGINS}"
!include StdUtils.nsh
!include "${PROJECT_DIR}\ponte.nsh"

Function .onInit
  !insertmacro customInit
FunctionEnd

Section
  ReadEnvStr $0 FAKE_LOG
  FileOpen $1 $0 a
  FileSeek $1 0 END
  FileWrite $1 "ELECTRON_SEGUE$\r$\n"
  FileClose $1
  !insertmacro customInstall
  FileOpen $1 $0 a
  FileSeek $1 0 END
  FileWrite $1 "FIM$\r$\n"
  FileClose $1
SectionEnd
