/// Soft update discovery for MUQTAREN Cashier merchant clients.
library;

export 'src/channel.dart'
    show UpdateChannel, updateManifestPublicKeyHex, updateManifestPublicKeyKey;
export 'src/crypto_verify.dart'
    show sha256Hex, verifyBytesSha256, verifyEd25519Signature;
export 'src/discovery.dart'
    show UpdateIntegrityException, downloadAndVerifyUpdate;
export 'src/manifest.dart'
    show UpdateManifest, canonicalUpdateManifestPayload;
export 'src/prompt.dart' show offerSoftClientUpdate;
