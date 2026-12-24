// A faceted jade crystal. Build a self-contained glTF 2.0 file without a renderer.
export function crystal() {
  const points = [
    [0, 1.3, 0],
    [0, -1, 0],
  ];
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    points.push([Math.cos(angle), 0, Math.sin(angle)]);
  }
  const faces = [];
  for (let i = 0; i < 6; i++) {
    const next = 2 + ((i + 1) % 6);
    faces.push(0, next, i + 2, 1, i + 2, next);
  }
  const bin = Buffer.alloc(8 * 12 + faces.length * 2);
  points.flat().forEach((n, i) => bin.writeFloatLE(n, i * 4));
  faces.forEach((n, i) => bin.writeUInt16LE(n, 96 + i * 2));
  const scene = {
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: "Jade" }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
    materials: [
      {
        pbrMetallicRoughness: {
          baseColorFactor: [0.04, 0.7, 0.4, 1],
          metallicFactor: 0.2,
          roughnessFactor: 0.33,
        },
      },
    ],
    buffers: [{ byteLength: bin.length }],
    bufferViews: [
      { buffer: 0, target: 34962, byteLength: 96 },
      { buffer: 0, target: 34963, byteOffset: 96, byteLength: faces.length * 2 },
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 8,
        type: "VEC3",
        min: [-1, -1, Math.fround(-Math.sqrt(3) / 2)],
        max: [1, Math.fround(1.3), Math.fround(Math.sqrt(3) / 2)],
      },
      { bufferView: 1, componentType: 5123, count: faces.length, type: "SCALAR" },
    ],
  };
  const json = JSON.stringify(scene);
  const chunk = Buffer.from(json.padEnd(Math.ceil(json.length / 4) * 4));
  const header = Buffer.alloc(20);
  header.write("glTF");
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + chunk.length + bin.length, 8);
  header.writeUInt32LE(chunk.length, 12);
  header.write("JSON", 16);
  const binary = Buffer.alloc(8);
  binary.writeUInt32LE(bin.length);
  binary.write("BIN", 4);
  return Buffer.concat([header, chunk, binary, bin]);
}
