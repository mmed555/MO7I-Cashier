import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:muqtaren_updates/src/crypto_verify.dart';

void main() {
  test('sha256 matches FIPS 180-4 / NIST vectors', () {
    expect(
      sha256Hex(const []),
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
    expect(
      sha256Hex(utf8.encode('abc')),
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(
      verifyBytesSha256(
        utf8.encode('abc'),
        'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
      ),
      isTrue,
    );
    expect(
      verifyBytesSha256(
        utf8.encode('abd'),
        'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
      ),
      isFalse,
    );
    expect(verifyBytesSha256(utf8.encode('abc'), 'not-a-sha256'), isFalse);
  });

  test('sha512 matches FIPS 180-4 / NIST vectors', () {
    expect(
      bytesToHex(sha512Bytes(const [])),
      'cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce'
      '47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e',
    );
    expect(
      bytesToHex(sha512Bytes(utf8.encode('abc'))),
      'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a'
      '2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
    );
  });

  test('ed25519 verifies RFC 8032 section 7.1 test vectors 1, 2, and 3', () {
    // TV1: empty message
    const pk1 =
        'd75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a';
    const sig1 =
        'e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e06522490155'
        '5fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b';
    expect(
      verifyEd25519Signature(
        message: const [],
        signatureHex: sig1,
        publicKeyHex: pk1,
      ),
      isTrue,
    );
    expect(
      verifyEd25519Signature(
        message: utf8.encode('tampered'),
        signatureHex: sig1,
        publicKeyHex: pk1,
      ),
      isFalse,
    );

    // TV2: 0x72
    const pk2 =
        '3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c';
    const sig2 =
        '92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da'
        '085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00';
    expect(
      verifyEd25519Signature(
        message: const [0x72],
        signatureHex: sig2,
        publicKeyHex: pk2,
      ),
      isTrue,
    );

    // TV3: 0xaf, 0x82
    const pk3 =
        'fc51cd8e6218a1a38da47ed00230f0580816ed13ba3303ac5deb911548908025';
    const sig3 =
        '6291d657deec24024827e69c3abe01a30ce548a284743a445e3680d7db5ac3ac'
        '18ff9b538d16f290ae67f760984dc6594a7c15e9716ed28dc027beceea1ec40a';
    expect(
      verifyEd25519Signature(
        message: const [0xaf, 0x82],
        signatureHex: sig3,
        publicKeyHex: pk3,
      ),
      isTrue,
    );
  });

  test('ed25519 fails closed on empty, short, or corrupted key/signature', () {
    const pk1 =
        'd75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a';
    const sig1 =
        'e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e06522490155'
        '5fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b';
    expect(
      verifyEd25519Signature(
        message: const [],
        signatureHex: sig1,
        publicKeyHex: '',
      ),
      isFalse,
    );
    expect(
      verifyEd25519Signature(
        message: const [],
        signatureHex: '00' * 64,
        publicKeyHex: pk1,
      ),
      isFalse,
    );
    expect(
      verifyEd25519Signature(
        message: const [],
        signatureHex: 'zz',
        publicKeyHex: pk1,
      ),
      isFalse,
    );
  });
}
