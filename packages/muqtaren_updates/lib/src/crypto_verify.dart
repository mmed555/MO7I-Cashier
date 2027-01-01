import 'dart:typed_data';

/// Pure-Dart cryptographic verification helpers for `muqtaren_updates`.
///
/// Implements FIPS 180-4 SHA-256 (for artifact integrity checks) and
/// FIPS 180-4 SHA-512 + RFC 8032 Ed25519 signature verification (for
/// detached `update.json` manifest verification) without adding external
/// pub dependencies (MO7I-SEC-029 / CWE-494, CWE-345).
const _hexDigits = '0123456789abcdef';

final RegExp _sha256HexPattern = RegExp(r'^[0-9a-fA-F]{64}$');
final RegExp _ed25519PublicKeyHexPattern = RegExp(r'^[0-9a-fA-F]{64}$');
final RegExp _ed25519SignatureHexPattern = RegExp(r'^[0-9a-fA-F]{128}$');

/// Returns lowercase hex encoding of [bytes].
String bytesToHex(List<int> bytes) {
  final buffer = StringBuffer();
  for (final byte in bytes) {
    final v = byte & 0xff;
    buffer.write(_hexDigits[(v >> 4) & 0x0f]);
    buffer.write(_hexDigits[v & 0x0f]);
  }
  return buffer.toString();
}

/// Decodes an exact-length hex string, or returns null on invalid input.
Uint8List? tryDecodeHex(String raw, {int? expectedByteLength}) {
  final hex = raw.trim();
  if (hex.isEmpty || hex.length.isOdd) return null;
  final byteLength = hex.length ~/ 2;
  if (expectedByteLength != null && byteLength != expectedByteLength) {
    return null;
  }
  final out = Uint8List(byteLength);
  for (var i = 0; i < byteLength; i++) {
    final hi = _hexNibble(hex.codeUnitAt(i * 2));
    final lo = _hexNibble(hex.codeUnitAt(i * 2 + 1));
    if (hi < 0 || lo < 0) return null;
    out[i] = (hi << 4) | lo;
  }
  return out;
}

int _hexNibble(int codeUnit) {
  if (codeUnit >= 0x30 && codeUnit <= 0x39) return codeUnit - 0x30;
  if (codeUnit >= 0x61 && codeUnit <= 0x66) return codeUnit - 0x57;
  if (codeUnit >= 0x41 && codeUnit <= 0x46) return codeUnit - 0x37;
  return -1;
}

/// True iff [raw] is a valid 64-character hex SHA-256 digest.
bool isValidSha256Hex(String raw) => _sha256HexPattern.hasMatch(raw);

/// True iff [raw] is a valid 64-character hex Ed25519 public key.
bool isValidEd25519PublicKeyHex(String raw) =>
    _ed25519PublicKeyHexPattern.hasMatch(raw);

/// True iff [raw] is a valid 128-character hex Ed25519 signature.
bool isValidEd25519SignatureHex(String raw) =>
    _ed25519SignatureHexPattern.hasMatch(raw);

/// Constant-time string comparison for ASCII hex digests.
bool constantTimeEqualsHex(String a, String b) {
  if (a.length != b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) {
    diff |= a.toLowerCase().codeUnitAt(i) ^ b.toLowerCase().codeUnitAt(i);
  }
  return diff == 0;
}

/// Computes SHA-256 digest bytes for [data].
Uint8List sha256Bytes(List<int> data) {
  final bitLength = data.length * 8;
  final padLength = (56 - ((data.length + 1) % 64) + 64) % 64;
  final totalLength = data.length + 1 + padLength + 8;
  final padded = Uint8List(totalLength);
  for (var i = 0; i < data.length; i++) {
    padded[i] = data[i] & 0xff;
  }
  padded[data.length] = 0x80;
  // Write 64-bit big-endian bit length.
  final lengthView = ByteData.sublistView(padded, totalLength - 8, totalLength);
  lengthView.setUint32(0, (bitLength >>> 32) & 0xffffffff, Endian.big);
  lengthView.setUint32(4, bitLength & 0xffffffff, Endian.big);

  var h0 = _sha256Init[0];
  var h1 = _sha256Init[1];
  var h2 = _sha256Init[2];
  var h3 = _sha256Init[3];
  var h4 = _sha256Init[4];
  var h5 = _sha256Init[5];
  var h6 = _sha256Init[6];
  var h7 = _sha256Init[7];

  final w = Uint32List(64);
  final view = ByteData.sublistView(padded);

  for (var offset = 0; offset < totalLength; offset += 64) {
    for (var i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, Endian.big);
    }
    for (var i = 16; i < 64; i++) {
      final x = w[i - 15];
      final y = w[i - 2];
      final s0 = _rotr32(x, 7) ^ _rotr32(x, 18) ^ (x >>> 3);
      final s1 = _rotr32(y, 17) ^ _rotr32(y, 19) ^ (y >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) & 0xffffffff;
    }

    var a = h0;
    var b = h1;
    var c = h2;
    var d = h3;
    var e = h4;
    var f = h5;
    var g = h6;
    var h = h7;

    for (var i = 0; i < 64; i++) {
      final s1 = _rotr32(e, 6) ^ _rotr32(e, 11) ^ _rotr32(e, 25);
      final ch = (e & f) ^ ((~e & 0xffffffff) & g);
      final temp1 = (h + s1 + ch + _sha256K[i] + w[i]) & 0xffffffff;
      final s0 = _rotr32(a, 2) ^ _rotr32(a, 13) ^ _rotr32(a, 22);
      final maj = (a & b) ^ (a & c) ^ (b & c);
      final temp2 = (s0 + maj) & 0xffffffff;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) & 0xffffffff;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) & 0xffffffff;
    }

    h0 = (h0 + a) & 0xffffffff;
    h1 = (h1 + b) & 0xffffffff;
    h2 = (h2 + c) & 0xffffffff;
    h3 = (h3 + d) & 0xffffffff;
    h4 = (h4 + e) & 0xffffffff;
    h5 = (h5 + f) & 0xffffffff;
    h6 = (h6 + g) & 0xffffffff;
    h7 = (h7 + h) & 0xffffffff;
  }

  final out = Uint8List(32);
  final outView = ByteData.sublistView(out);
  outView.setUint32(0, h0, Endian.big);
  outView.setUint32(4, h1, Endian.big);
  outView.setUint32(8, h2, Endian.big);
  outView.setUint32(12, h3, Endian.big);
  outView.setUint32(16, h4, Endian.big);
  outView.setUint32(20, h5, Endian.big);
  outView.setUint32(24, h6, Endian.big);
  outView.setUint32(28, h7, Endian.big);
  return out;
}

/// Computes lowercase hex SHA-256 digest for [data].
String sha256Hex(List<int> data) => bytesToHex(sha256Bytes(data));

/// Returns true iff the SHA-256 digest of [bytes] matches [expectedSha256Hex].
bool verifyBytesSha256(List<int> bytes, String expectedSha256Hex) {
  if (!isValidSha256Hex(expectedSha256Hex)) return false;
  return constantTimeEqualsHex(sha256Hex(bytes), expectedSha256Hex);
}

int _rotr32(int value, int shift) {
  final v = value & 0xffffffff;
  return ((v >>> shift) | (v << (32 - shift))) & 0xffffffff;
}

const List<int> _sha256Init = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
];

const List<int> _sha256K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

// ---------------------------------------------------------------------------
// SHA-512 (BigInt 64-bit arithmetic for cross-platform safety)
// ---------------------------------------------------------------------------

final BigInt _mask64 = (BigInt.one << 64) - BigInt.one;

BigInt _rotr64(BigInt x, int shift) =>
    ((x >> shift) | (x << (64 - shift))) & _mask64;

/// Computes SHA-512 digest bytes for [data].
Uint8List sha512Bytes(List<int> data) {
  final bitLength = BigInt.from(data.length) * BigInt.from(8);
  final padLength = (112 - ((data.length + 1) % 128) + 128) % 128;
  final totalLength = data.length + 1 + padLength + 16;
  final padded = Uint8List(totalLength);
  for (var i = 0; i < data.length; i++) {
    padded[i] = data[i] & 0xff;
  }
  padded[data.length] = 0x80;
  for (var i = 0; i < 16; i++) {
    padded[totalLength - 1 - i] =
        ((bitLength >> (i * 8)) & BigInt.from(0xff)).toInt();
  }

  var h0 = _sha512Init[0];
  var h1 = _sha512Init[1];
  var h2 = _sha512Init[2];
  var h3 = _sha512Init[3];
  var h4 = _sha512Init[4];
  var h5 = _sha512Init[5];
  var h6 = _sha512Init[6];
  var h7 = _sha512Init[7];

  final w = List<BigInt>.filled(80, BigInt.zero);

  for (var offset = 0; offset < totalLength; offset += 128) {
    for (var i = 0; i < 16; i++) {
      var word = BigInt.zero;
      final base = offset + i * 8;
      for (var j = 0; j < 8; j++) {
        word = (word << 8) | BigInt.from(padded[base + j]);
      }
      w[i] = word;
    }
    for (var i = 16; i < 80; i++) {
      final x = w[i - 15];
      final y = w[i - 2];
      final s0 = _rotr64(x, 1) ^ _rotr64(x, 8) ^ (x >> 7);
      final s1 = _rotr64(y, 19) ^ _rotr64(y, 61) ^ (y >> 6);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) & _mask64;
    }

    var a = h0;
    var b = h1;
    var c = h2;
    var d = h3;
    var e = h4;
    var f = h5;
    var g = h6;
    var h = h7;

    for (var i = 0; i < 80; i++) {
      final s1 = _rotr64(e, 14) ^ _rotr64(e, 18) ^ _rotr64(e, 41);
      final ch = (e & f) ^ ((e ^ _mask64) & g);
      final temp1 = (h + s1 + ch + _sha512K[i] + w[i]) & _mask64;
      final s0 = _rotr64(a, 28) ^ _rotr64(a, 34) ^ _rotr64(a, 39);
      final maj = (a & b) ^ (a & c) ^ (b & c);
      final temp2 = (s0 + maj) & _mask64;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) & _mask64;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) & _mask64;
    }

    h0 = (h0 + a) & _mask64;
    h1 = (h1 + b) & _mask64;
    h2 = (h2 + c) & _mask64;
    h3 = (h3 + d) & _mask64;
    h4 = (h4 + e) & _mask64;
    h5 = (h5 + f) & _mask64;
    h6 = (h6 + g) & _mask64;
    h7 = (h7 + h) & _mask64;
  }

  final out = Uint8List(64);
  final state = [h0, h1, h2, h3, h4, h5, h6, h7];
  for (var i = 0; i < 8; i++) {
    final word = state[i];
    for (var j = 0; j < 8; j++) {
      out[i * 8 + j] = ((word >> ((7 - j) * 8)) & BigInt.from(0xff)).toInt();
    }
  }
  return out;
}

final List<BigInt> _sha512Init = [
  '6a09e667f3bcc908', 'bb67ae8584caa73b',
  '3c6ef372fe94f82b', 'a54ff53a5f1d36f1',
  '510e527fade682d1', '9b05688c2b3e6c1f',
  '1f83d9abfb41bd6b', '5be0cd19137e2179',
].map((h) => BigInt.parse(h, radix: 16)).toList(growable: false);

final List<BigInt> _sha512K = [
  '428a2f98d728ae22', '7137449123ef65cd', 'b5c0fbcfec4d3b2f', 'e9b5dba58189dbbc',
  '3956c25bf348b538', '59f111f1b605d019', '923f82a4af194f9b', 'ab1c5ed5da6d8118',
  'd807aa98a3030242', '12835b0145706fbe', '243185be4ee4b28c', '550c7dc3d5ffb4e2',
  '72be5d74f27b896f', '80deb1fe3b1696b1', '9bdc06a725c71235', 'c19bf174cf692694',
  'e49b69c19ef14ad2', 'efbe4786384f25e3', '0fc19dc68b8cd5b5', '240ca1cc77ac9c65',
  '2de92c6f592b0275', '4a7484aa6ea6e483', '5cb0a9dcbd41fbd4', '76f988da831153b5',
  '983e5152ee66dfab', 'a831c66d2db43210', 'b00327c898fb213f', 'bf597fc7beef0ee4',
  'c6e00bf33da88fc2', 'd5a79147930aa725', '06ca6351e003826f', '142929670a0e6e70',
  '27b70a8546d22ffc', '2e1b21385c26c926', '4d2c6dfc5ac42aed', '53380d139d95b3df',
  '650a73548baf63de', '766a0abb3c77b2a8', '81c2c92e47edaee6', '92722c851482353b',
  'a2bfe8a14cf10364', 'a81a664bbc423001', 'c24b8b70d0f89791', 'c76c51a30654be30',
  'd192e819d6ef5218', 'd69906245565a910', 'f40e35855771202a', '106aa07032bbd1b8',
  '19a4c116b8d2d0c8', '1e376c085141ab53', '2748774cdf8eeb99', '34b0bcb5e19b48a8',
  '391c0cb3c5c95a63', '4ed8aa4ae3418acb', '5b9cca4f7763e373', '682e6ff3d6b2b8a3',
  '748f82ee5defb2fc', '78a5636f43172f60', '84c87814a1f0ab72', '8cc702081a6439ec',
  '90befffa23631e28', 'a4506cebde82bde9', 'bef9a3f7b2c67915', 'c67178f2e372532b',
  'ca273eceea26619c', 'd186b8c721c0c207', 'eada7dd6cde0eb1e', 'f57d4f7fee6ed178',
  '06f067aa72176fba', '0a637dc5a2c898a6', '113f9804bef90dae', '1b710b35131c471b',
  '28db77f523047d84', '32caab7b40c72493', '3c9ebe0a15c9bebc', '431d67c49c100d4c',
  '4cc5d4becb3e42b6', '597f299cfc657e2a', '5fcb6fab3ad6faec', '6c44198c4a475817',
].map((h) => BigInt.parse(h, radix: 16)).toList(growable: false);

// ---------------------------------------------------------------------------
// RFC 8032 Ed25519 signature verification (verify-only)
// ---------------------------------------------------------------------------

final BigInt _edP = BigInt.parse(
  '7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffed',
  radix: 16,
);
final BigInt _edL = BigInt.parse(
  '1000000000000000000000000000000014def9dea2f79cd65812631a5cf5d3ed',
  radix: 16,
);
final BigInt _edD = BigInt.parse(
  '52036cee2b6ffe738cc740797779e89800700a4d4141d8ab75eb4dca135978a3',
  radix: 16,
);
final BigInt _edI = BigInt.parse(
  '2b8324804fc1df0b2b4d00993dfbd7a72f431806ad2fe478c4ee1b274a0ea0b0',
  radix: 16,
);
final BigInt _edBx = BigInt.parse(
  '216936d3cd6e53fec0a4e231fdd6dc5c692cc7609525a7b2c9562d608f25d51a',
  radix: 16,
);
final BigInt _edBy = BigInt.parse(
  '6666666666666666666666666666666666666666666666666666666666666658',
  radix: 16,
);
final BigInt _edExpP38 = (_edP + BigInt.from(3)) >> 3;
final BigInt _edMask255 = (BigInt.one << 255) - BigInt.one;
final BigInt _edTwoD = (_edD * BigInt.two) % _edP;

class _EdPoint {
  const _EdPoint(this.x, this.y, this.z, this.t);

  final BigInt x;
  final BigInt y;
  final BigInt z;
  final BigInt t;

  static final _EdPoint identity = _EdPoint(
    BigInt.zero,
    BigInt.one,
    BigInt.one,
    BigInt.zero,
  );
  static final _EdPoint basePoint = _EdPoint(
    _edBx,
    _edBy,
    BigInt.one,
    (_edBx * _edBy) % _edP,
  );
}

BigInt _modP(BigInt x) {
  final r = x % _edP;
  return r.isNegative ? r + _edP : r;
}

BigInt _decodeLittleEndian(List<int> bytes, int start, int length) {
  var result = BigInt.zero;
  for (var i = length - 1; i >= 0; i--) {
    result = (result << 8) | BigInt.from(bytes[start + i] & 0xff);
  }
  return result;
}

_EdPoint _edAdd(_EdPoint p, _EdPoint q) {
  final a = _modP((p.y - p.x) * (q.y - q.x));
  final b = _modP((p.y + p.x) * (q.y + q.x));
  final c = _modP(_edTwoD * p.t * q.t);
  final d = _modP(BigInt.two * p.z * q.z);
  final e = _modP(b - a);
  final f = _modP(d - c);
  final g = _modP(d + c);
  final h = _modP(b + a);
  return _EdPoint(
    _modP(e * f),
    _modP(g * h),
    _modP(f * g),
    _modP(e * h),
  );
}

_EdPoint _edScalarMult(_EdPoint point, BigInt scalar) {
  var result = _EdPoint.identity;
  var addend = point;
  var k = scalar;
  while (k > BigInt.zero) {
    if (k.isOdd) {
      result = _edAdd(result, addend);
    }
    addend = _edAdd(addend, addend);
    k = k >> 1;
  }
  return result;
}

_EdPoint? _edDecodePoint(List<int> bytes, int start) {
  final encoded = _decodeLittleEndian(bytes, start, 32);
  final sign = (encoded >> 255) & BigInt.one;
  final y = encoded & _edMask255;
  if (y >= _edP) return null;

  final y2 = _modP(y * y);
  final u = _modP(y2 - BigInt.one);
  final v = _modP(_edD * y2 + BigInt.one);
  if (v == BigInt.zero) return null;
  final x2 = _modP(u * v.modInverse(_edP));

  BigInt x;
  if (x2 == BigInt.zero) {
    if (sign != BigInt.zero) return null;
    x = BigInt.zero;
  } else {
    x = x2.modPow(_edExpP38, _edP);
    if (_modP(x * x) != x2) {
      x = _modP(x * _edI);
    }
    if (_modP(x * x) != x2) return null;
    if ((x & BigInt.one) != sign) {
      x = _edP - x;
    }
  }
  return _EdPoint(x, y, BigInt.one, _modP(x * y));
}

bool _edEqual(_EdPoint p, _EdPoint q) {
  return _modP(p.x * q.z - q.x * p.z) == BigInt.zero &&
      _modP(p.y * q.z - q.y * p.z) == BigInt.zero;
}

/// Verifies an RFC 8032 Ed25519 [signature] (64 bytes) over [message] using
/// [publicKey] (32 bytes). Returns false on any malformed input or mismatch.
bool verifyEd25519Bytes({
  required List<int> message,
  required List<int> signature,
  required List<int> publicKey,
}) {
  if (signature.length != 64 || publicKey.length != 32) return false;
  final a = _edDecodePoint(publicKey, 0);
  if (a == null) return false;
  final r = _edDecodePoint(signature, 0);
  if (r == null) return false;
  final s = _decodeLittleEndian(signature, 32, 32);
  if (s >= _edL) return false;

  final digestInput = Uint8List(64 + message.length);
  for (var i = 0; i < 32; i++) {
    digestInput[i] = signature[i] & 0xff;
    digestInput[32 + i] = publicKey[i] & 0xff;
  }
  for (var i = 0; i < message.length; i++) {
    digestInput[64 + i] = message[i] & 0xff;
  }

  final h = _decodeLittleEndian(sha512Bytes(digestInput), 0, 64) % _edL;
  final lhs = _edScalarMult(_EdPoint.basePoint, s);
  final rhs = _edAdd(r, _edScalarMult(a, h));
  return _edEqual(lhs, rhs);
}

/// Verifies an Ed25519 signature encoded as 128 hex chars against a 64-char
/// hex public key. Fails closed on missing/invalid keys or signatures.
bool verifyEd25519Signature({
  required List<int> message,
  required String signatureHex,
  required String publicKeyHex,
}) {
  if (!isValidEd25519SignatureHex(signatureHex)) return false;
  if (!isValidEd25519PublicKeyHex(publicKeyHex)) return false;
  final signature = tryDecodeHex(signatureHex, expectedByteLength: 64);
  final publicKey = tryDecodeHex(publicKeyHex, expectedByteLength: 32);
  if (signature == null || publicKey == null) return false;
  return verifyEd25519Bytes(
    message: message,
    signature: signature,
    publicKey: publicKey,
  );
}
