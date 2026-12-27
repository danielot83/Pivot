"""Borra del servidor los archivos viejos de old-server-files.list, y ningún otro.
Lo lanza a mano .github/workflows/clean-server.yml. Uso: python3 clean-server.py list|delete
  list    solo mira: dice cuáles siguen ahí (no cambia nada)
  delete  los borra y quita las carpetas que queden vacías
Se para sin tocar nada si algún archivo de la lista forma parte de la web de hoy."""
import ftplib, os, ssl, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, "..", ".."); BASE = "sites/playpivot.app"
mode = sys.argv[1] if len(sys.argv) > 1 else "list"
if mode not in ("list", "delete"): sys.exit("Uso: clean-server.py list|delete")
files = [l for l in open(os.path.join(HERE, "old-server-files.list"), encoding="utf-8").read().split("\n") if l]
NOT_WEB = (".md", ".sql", ".py", ".txt")                      # lo mismo que excluye deploy-infomaniak.yml
shared = {f for _, _, fs in os.walk(os.path.join(ROOT, "shared")) for f in fs} | set(os.listdir(os.path.join(ROOT, "modules", "help")))
for f in files:
    if f.startswith("/") or ".." in f.split("/"): sys.exit("Ruta no permitida: " + f)
    if f.startswith(("tools/", "docs/")) or f.endswith(NOT_WEB): continue
    if os.path.exists(os.path.join(ROOT, f)) or f in shared: sys.exit("Este archivo es de la web de hoy, no borro nada: " + f)
if "--check" in sys.argv: print(len(files), "archivos en la lista; ninguno es de la web de hoy"); sys.exit()
host, user, pw = (os.environ["FTP_" + k] for k in ("SERVER", "USERNAME", "PASSWORD"))
# Solo con cifrado: sin él, la contraseña viajaría a la vista. Primero comprueba también el certificado del servidor.
try: ftp = ftplib.FTP_TLS(host, timeout=60, encoding="utf-8", context=ssl.create_default_context()); ftp.auth(); print("conexión cifrada, certificado correcto")
except ssl.SSLError: ftp = ftplib.FTP_TLS(host, timeout=60, encoding="utf-8"); ftp.auth(); print("conexión cifrada, pero el certificado no lleva el nombre del servidor")
ftp.login(user, pw); ftp.prot_p()
home = ftp.pwd().rstrip("/"); there, dirs = [], {}
def names(d):
    if d not in dirs:
        try: ftp.cwd(f"{home}/{BASE}/{d}".rstrip("/")); dirs[d] = {os.path.basename(n) for n in ftp.nlst()} - {".", ".."}
        except ftplib.error_perm: dirs[d] = set()
    return dirs[d]
if "index.html" not in names(""): sys.exit("No encuentro index.html: esta no es la carpeta de la web")
if mode == "list": print(".htaccess (reglas del servidor):", "ya hay uno" if ".htaccess" in names("") else "no hay ninguno")
for f in files:
    if os.path.basename(f) in names(os.path.dirname(f)): there.append(f)
print(f"{len(there)} de {len(files)} siguen en el servidor")
for f in there:
    if mode == "delete": ftp.delete(f"{home}/{BASE}/{f}")
    print("borrado" if mode == "delete" else "sigue", f)
if mode == "delete":
    folders = {"tools", "docs"} | {os.path.dirname(f) for f in files if "/" in f}
    for d in sorted(folders, key=len, reverse=True):
        dirs.pop(d, None); left = names(d); ftp.cwd(f"{home}/{BASE}")
        if left: print("carpeta NO vacía, se queda:", d, sorted(left)); continue
        try: ftp.rmd(f"{home}/{BASE}/{d}"); print("carpeta quitada", d)
        except ftplib.error_perm: pass
ftp.quit()
