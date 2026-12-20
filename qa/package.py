"""Package the offline viewer, editable models, local data and QA evidence."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

project = Path(__file__).resolve().parents[1]
output = project / "Hubble-SM4-project.zip"
files = set("README.md build.mjs package.json package-lock.json Hubble-SM4.html Hubble-SM4.blend Hubble-SM4.glb".split())
for folder in ("src", "references", "observations", "skydata"):
    files.update(f.relative_to(project).as_posix() for f in (project / folder).iterdir() if f.is_file())
for ext in ("mjs", "py"):
    files.update(f"qa/{p.name}" for p in (project / "qa").glob("*." + ext))
evidence = """
home.png Panel-check.jpg Blender-preview.png match.png mobile.png mobile-open.png names.png
verification.json observacao.png ceu-celular.png captura.png captura-celular.png simulacao.png
sirius.png expondo.png observation.json exposure.json
"""
files.update("qa/" + name for name in evidence.split())
staged = project / "qa" / "Hubble-SM4-project.staged.zip"
with ZipFile(staged, "w", compression=ZIP_DEFLATED, compresslevel=4) as archive:
    for name in sorted(files):
        archive.write(project / name, "Hubble-SM4/" + name)
with ZipFile(staged) as archive:
    assert not archive.testzip()
    assert archive.read("Hubble-SM4/Hubble-SM4.html") == (project / "Hubble-SM4.html").read_bytes()
    assert len(archive.namelist()) == len(files)
staged.replace(output)
print(output.name, output.stat().st_size, "bytes", len(files), "files verified")
