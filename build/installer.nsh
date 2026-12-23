; O ULTRON fica sempre aberto (barra no topo). Se o instalador rodar com ele
; aberto, o app.asar está em uso e não é substituído: a versão nova "instala"
; mas nada muda. Aqui o instalador fecha o app antes de copiar os arquivos.
!macro customCheckAppRunning
  nsExec::Exec `"$SYSDIR\taskkill.exe" /F /T /IM "${APP_EXECUTABLE_FILENAME}"`
  Pop $0
  Sleep 1500
!macroend
