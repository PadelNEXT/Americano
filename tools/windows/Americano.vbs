' Padel Americano (reception PC). Starts the local server hidden (a second start exits by itself).
' With /open it also opens the app in its own Edge window. Server log: C:\PadelData\server.log
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
repo = fso.GetParentFolderName(fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName)))
dataDir = "C:\PadelData"
If Not fso.FolderExists(dataDir) Then fso.CreateFolder(dataDir)
sh.Run "cmd /c node """ & repo & "\tools\serve.js"" 8080 ""--data=" & dataDir & """ >> """ & dataDir & "\server.log"" 2>&1", 0, False
If WScript.Arguments.Count > 0 Then
  If LCase(WScript.Arguments(0)) = "/open" Then
    WScript.Sleep 1500
    sh.Run "msedge --app=http://localhost:8080/", 1, False
  End If
End If
