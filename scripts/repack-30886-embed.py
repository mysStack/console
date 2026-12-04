"""Recompress one verified gzip blob in the test OCI layout, preserving the tar and image config."""
import gzip
import hashlib
import json
import sys
from pathlib import Path

root = Path(sys.argv[1])
blobs = root / "blobs" / "sha256"
target_layer = "sha256:ff1697b1acb2e021cae18701ea5743c3fe0ce6075174f9b8d5d665e865d73837"


def digest(data):
    return "sha256:" + hashlib.sha256(data).hexdigest()


def read_blob(descriptor):
    data = (blobs / descriptor["digest"].split(":")[1]).read_bytes()
    assert digest(data) == descriptor["digest"] and len(data) == descriptor["size"]
    return data


def replace_blob(descriptor, data):
    descriptor["digest"] = digest(data)
    descriptor["size"] = len(data)
    (blobs / descriptor["digest"].split(":")[1]).write_bytes(data)


index_path = root / "index.json"
index = json.loads(index_path.read_bytes())
assert len(index["manifests"]) == 1
entry = index["manifests"][0]
assert entry["digest"] == "sha256:58c9ec42bdd413b213831c1126ff3b2485b1f7b4edef5b65ce88a050cca319e8"
manifest = json.loads(read_blob(entry))
config = json.loads(read_blob(manifest["config"]))
assert config["architecture"] == "amd64" and config["os"] == "linux"
layers = manifest["layers"]
assert len(layers) == len(config["rootfs"]["diff_ids"])
assert sum(layer["digest"] == target_layer for layer in layers) == 1
for layer, diff_id in zip(layers, config["rootfs"]["diff_ids"]):
    compressed = read_blob(layer)
    raw = gzip.decompress(compressed)
    assert digest(raw) == diff_id
    if layer["digest"] == target_layer:
        packed = gzip.compress(raw, compresslevel=1, mtime=0)
        assert gzip.decompress(packed) == raw and digest(packed) != target_layer
        replace_blob(layer, packed)
        print("verified unchanged layer contents", diff_id, "new compressed blob", layer["digest"])
verified = json.dumps(manifest, separators=(",", ":")).encode()
replace_blob(entry, verified)
index_path.write_text(json.dumps(index))
(root / "verified-manifest").write_bytes(verified)
print("verified manifest", digest(verified), "original image config", manifest["config"]["digest"])
