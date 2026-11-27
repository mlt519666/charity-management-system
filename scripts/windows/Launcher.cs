using System;
using System.IO;
using System.IO.Compression;
using System.Diagnostics;
using System.Reflection;
using System.Windows.Forms;
class Launcher {
 [STAThread] static void Main() {
  try {
   string root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"LinkCharity","runtime-v1");
   string marker=Path.Combine(root,"ready");
   if(!File.Exists(marker)) {
    Directory.CreateDirectory(root);
    string zip=Path.Combine(root,"payload.zip");
    using(var input=Assembly.GetExecutingAssembly().GetManifestResourceStream("payload"))
    using(var output=File.Create(zip)) input.CopyTo(output);
    ZipFile.ExtractToDirectory(zip,root);
    File.Delete(zip);
    File.WriteAllText(marker,"1");
   }
   var proc=Process.Start(new ProcessStartInfo {
    FileName=Path.Combine(root,"powershell","pwsh.exe"),
    Arguments="-NoProfile -ExecutionPolicy Bypass -File \""+Path.Combine(root,"run.ps1")+"\"",
    UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=root
   });
   proc.WaitForExit();
   if(proc.ExitCode!=0) MessageBox.Show("Startup failed. Logs: "+Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"LinkCharity","data"),"LINK");
  } catch(Exception e) { MessageBox.Show(e.Message,"LINK"); }
 }
}

