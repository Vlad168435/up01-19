from os import environ
from pathlib import Path
import re
from shutil import copy2
from subprocess import run
import sys
from zipfile import ZIP_DEFLATED, ZipFile


ANDROID = Path(__file__).resolve().parent
MOBILE = ANDROID.parent


def windows_short_path(path):
    from ctypes import create_unicode_buffer, windll

    buffer = create_unicode_buffer(32768)
    if not windll.kernel32.GetShortPathNameW(str(path), buffer, len(buffer)):
        raise OSError("Не удалось получить путь для Android SDK: " + str(path))
    return Path(buffer.value)


def build_html(name):
    source = (MOBILE / name).read_text(encoding="utf-8")
    css = (MOBILE / "style.css").read_text(encoding="utf-8")
    source = source.replace('<link rel="stylesheet" href="style.css">', "<style>\n" + css + "\n</style>")
    result = re.sub(
        r'<script defer src="([^"]+)"></script>',
        lambda match: inline_script(match[1]),
        source,
    )
    license_name = "jsQR.LICENSE" if name == "index.html" else "qrcode.LICENSE"
    notice = (MOBILE / "vendor" / license_name).read_text(encoding="utf-8").replace("-->", "-- >")
    return result.replace("</body>", "<!--\n" + notice + "\n-->\n</body>")


def inline_script(name):
    script = (MOBILE / name).read_text(encoding="utf-8")
    safe = re.sub(r"</script", r"<\\/script", script, flags=re.IGNORECASE)
    if name.startswith("vendor/") or name == "core.js":
        return "<script>\n" + safe + "\n</script>"
    return "<script>window.addEventListener('DOMContentLoaded', function () {\n" + safe + "\n});</script>"


def package(output, workspace):
    output.mkdir(parents=True, exist_ok=True)
    (output / "Dogovor.html").write_text(build_html("index.html"), encoding="utf-8")
    (output / "Dogovor-QR-PC.html").write_text(build_html("sender.html"), encoding="utf-8")
    version = (MOBILE / "VERSION").read_text(encoding="utf-8").strip()
    assert f'"{version}"' in (MOBILE / "core.js").read_text(encoding="utf-8")
    sdk = Path(environ.get("ANDROID_HOME", Path.home() / "AppData/Local/Android/Sdk"))
    jdk = Path(environ.get("JAVA_HOME", "C:/Program Files/Android/Android Studio/jbr")) / "bin"
    tools = sdk / "build-tools/36.1.0"
    platform = sdk / "platforms/android-36.1/android.jar"

    def checked(*args):
        run([str(part) for part in args], check=True)

    classes = workspace / "classes"
    assets = workspace / "assets"
    for folder in (classes, assets):
        folder.mkdir(parents=True, exist_ok=True)
    copy2(output / "Dogovor.html", assets / "index.html")
    for license in (MOBILE / "vendor").glob("*.LICENSE"):
        copy2(license, assets / license.name)
    checked(jdk/"javac.exe", "--release", "8", "-classpath", platform, "-d", classes, ANDROID/"MainActivity.java")
    class_jar = workspace / "classes.jar"
    with ZipFile(class_jar, "w", ZIP_DEFLATED) as jar:
        for item in classes.rglob("*.class"):
            jar.write(item, item.relative_to(classes).as_posix())
    checked(jdk/"java.exe", "-cp", tools/"lib/d8.jar", "com.android.tools.r8.D8",
            "--lib", platform, "--min-api", 24, "--output", workspace, class_jar)
    native_workspace = windows_short_path(workspace)
    resources = native_workspace / "resources.zip"
    checked(tools/"aapt2.exe", "compile", "--dir", windows_short_path(ANDROID/"res"), "-o", resources)
    unsigned = native_workspace / "unsigned.apk"
    checked(tools/"aapt2.exe", "link", "-o", unsigned, "-I", windows_short_path(platform), "--manifest",
            windows_short_path(ANDROID/"AndroidManifest.xml"), "-A", windows_short_path(assets), resources)
    with ZipFile(unsigned, "a", ZIP_DEFLATED) as apk:
        apk.write(workspace/"classes.dex", "classes.dex")
    aligned = native_workspace / "aligned.apk"
    checked(tools/"zipalign.exe", "-f", 4, unsigned, aligned)
    key = workspace / "dogovor-dev.jks"
    if not key.exists():
        checked(jdk/"keytool.exe", "-genkeypair", "-alias", "dogovor-dev", "-keystore", key,
                "-storepass", "android", "-keypass", "android", "-keyalg", "RSA", "-keysize", 2048,
                "-dname", "CN=Dogovor 19 Development", "-validity", 10000)
    signer = tools / "lib/apksigner.jar"
    final = output / "Dogovor.apk"
    checked(jdk/"java.exe", "-jar", signer, "sign", "--ks", key, "--ks-pass", "pass:android",
            "--ks-key-alias", "dogovor-dev", "--v4-signing-enabled", "false", "--out", final, aligned)
    checked(jdk/"java.exe", "-jar", signer, "verify", "--verbose", final)


if __name__ == "__main__":
    package(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve())
