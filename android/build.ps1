$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { "$env:LOCALAPPDATA\Android\Sdk" }
$tools = "$sdk\build-tools\36.0.0"
$jdk = if ($env:GYMQUEST_JAVA_HOME) { $env:GYMQUEST_JAVA_HOME } else { 'C:\Program Files\Java\jdk-24' }
$gradle = if ($env:GRADLE_HOME) { "$env:GRADLE_HOME\bin\gradle.bat" } else {
    "$env:LOCALAPPDATA\GymQuest\gradle-8.14.3\bin\gradle.bat"
}
$firebase = "$env:LOCALAPPDATA\GymQuest\google-services.json"
$originalJava = $env:JAVA_HOME
$originalSdk = $env:ANDROID_HOME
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
    New-Item -ItemType Directory -Force -Path $build,"$build\assets",$signing | Out-Null
    Copy-Item -LiteralPath "$root\GymQuest.html" -Destination "$build\assets\GymQuest.html"
    if (Test-Path $firebase) { Copy-Item -LiteralPath $firebase -Destination "$PSScriptRoot\google-services.json" }
    if (!(Test-Path "$PSScriptRoot\google-services.json")) { throw 'Missing Firebase Android configuration.' }
    $env:JAVA_HOME = $jdk
    $env:ANDROID_HOME = $sdk
    Invoke-BuildTool $gradle @('-p',$PSScriptRoot,'--no-daemon','assembleRelease')
    $unsigned = "$build\outputs\apk\release\GymQuest-release-unsigned.apk"
    Invoke-BuildTool "$tools\zipalign.exe" @('-f','-P','16','4',$unsigned,"$build\aligned.apk")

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
    Invoke-BuildTool node @('scripts/android-release.mjs','--signed')
} finally {
    $env:JAVA_HOME = $originalJava
    $env:ANDROID_HOME = $originalSdk
    Remove-Item Env:GYMQUEST_SIGNING_PASSWORD -ErrorAction SilentlyContinue
    Pop-Location
}
