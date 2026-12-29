$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { "$env:LOCALAPPDATA\Android\Sdk" }
$tools = "$sdk\build-tools\36.0.0"
$platform = "$sdk\platforms\android-36\android.jar"
$jdk = if ($env:JAVA_HOME) { $env:JAVA_HOME } else { 'C:\Program Files\Java\jdk-24' }
$build = "$PSScriptRoot\build"
$signing = "$env:LOCALAPPDATA\GymQuest\signing"
$store = "$signing\gymquest.p12"
$passwordFile = "$signing\password.txt"

function Invoke-BuildTool([string]$program, [string[]]$arguments) {
    & $program @arguments
    if ($LASTEXITCODE -ne 0) { throw "$program failed with exit code $LASTEXITCODE" }
}

Push-Location $root
try {
    Invoke-BuildTool npm.cmd @('run','build')
    New-Item -ItemType Directory -Force -Path $build,"$build\assets","$build\classes",$signing | Out-Null
    Copy-Item -LiteralPath "$root\GymQuest.html" -Destination "$build\assets\GymQuest.html"
    Invoke-BuildTool "$tools\aapt2.exe" @('compile','--dir',"$PSScriptRoot\res",'-o',"$build\resources.zip")
    Invoke-BuildTool "$tools\aapt2.exe" @('link','-I',$platform,'--manifest',"$PSScriptRoot\AndroidManifest.xml",
        '-A',"$build\assets",'-o',"$build\unsigned.apk","$build\resources.zip")
    Invoke-BuildTool "$jdk\bin\javac.exe" @('--release','8','-encoding','UTF-8','-classpath',$platform,
        '-d',"$build\classes","$PSScriptRoot\src\MainActivity.java")
    $classes = Get-ChildItem "$build\classes" -Recurse -Filter '*.class'
    Invoke-BuildTool "$jdk\bin\java.exe" (@('-cp',"$tools\lib\d8.jar",'com.android.tools.r8.D8',
        '--release','--min-api','26','--lib',$platform,'--output',$build) + $classes.FullName)
    Invoke-BuildTool "$jdk\bin\jar.exe" @('ufM',"$build\unsigned.apk",'-C',$build,'classes.dex')
    Invoke-BuildTool "$tools\zipalign.exe" @('-f','4',"$build\unsigned.apk","$build\aligned.apk")

    # Keep the signing key outside the project and protect its password with Windows DPAPI.
    if (!(Test-Path $passwordFile)) {
        if (Test-Path $store) { throw 'Restore the original signing password before building.' }
        $secret = [guid]::NewGuid().ToString('N') | ConvertTo-SecureString -AsPlainText -Force
        $secret | ConvertFrom-SecureString | Set-Content -LiteralPath $passwordFile
    }
    $secret = Get-Content -LiteralPath $passwordFile | ConvertTo-SecureString
    $env:GYMQUEST_SIGNING_PASSWORD = [System.Net.NetworkCredential]::new('', $secret).Password
    if (!(Test-Path $store)) {
        Invoke-BuildTool "$jdk\bin\keytool.exe" @('-genkeypair','-alias','gymquest','-storetype','PKCS12',
            '-keystore',$store,'-storepass:env','GYMQUEST_SIGNING_PASSWORD','-keyalg','RSA','-keysize','3072',
            '-validity','10000','-dname','CN=GymQuest')
    }
    $signer = "$tools\lib\apksigner.jar"
    Invoke-BuildTool "$jdk\bin\java.exe" @('-jar',$signer,'sign','--ks',$store,'--ks-key-alias','gymquest',
        '--ks-pass','env:GYMQUEST_SIGNING_PASSWORD','--v4-signing-enabled','false',
        '--out',"$build\GymQuest.apk","$build\aligned.apk")
    Invoke-BuildTool "$jdk\bin\java.exe" @('-jar',$signer,'verify','--verbose',"$build\GymQuest.apk")
    Invoke-BuildTool "$tools\zipalign.exe" @('-c','4',"$build\GymQuest.apk")
    Copy-Item -LiteralPath "$build\GymQuest.apk" -Destination "$root\GymQuest.apk"
} finally {
    Remove-Item Env:GYMQUEST_SIGNING_PASSWORD -ErrorAction SilentlyContinue
    Pop-Location
}
