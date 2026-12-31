import { languageOf } from '../shared/languages.ts';
import { wanted } from '../shared/files.ts';
import { strToU8, zipSync } from 'fflate';
import assert from 'node:assert/strict';
import test from 'node:test';
import { parseRepo, readZip } from './repo.ts';

test('parseRepo accepts links and short names', () => {
  for (const input of ['a/b', 'github.com/a/b', 'https://github.com/a/b.git', 'https://www.github.com/a/b/']) {
    assert.deepEqual(parseRepo(input), { owner: 'a', name: 'b' });
  }
});

test('parseRepo rejects other hosts and path tricks', () => {
  for (const input of ['', 'evil.com/a/b', 'https://evil.com/a/b', 'a/..', 'a/b/c', 'a/b?x=1']) {
    assert.throws(() => parseRepo(input), input);
  }
});

test('readZip counts lines and skips junk', () => {
  const zip = zipSync({
    'r-abc/src/a.ts': strToU8('one\ntwo\n'),
    'r-abc/b.py': strToU8('one\ntwo'),
    'r-abc/empty.js': strToU8(''),
    'r-abc/node_modules/x.js': strToU8('x'),
    'r-abc/logo.png': strToU8('x'),
    'r-abc/package-lock.json': strToU8('{}'),
  });
  assert.deepEqual(readZip(zip).files.map((f) => [f.path, f.lines]).sort(), [['b.py', 2], ['empty.js', 0], ['src/a.ts', 2]]);
});

test('files are named by language', () => {
  assert.equal(languageOf('lib/main.dart')?.name, 'Dart');
  assert.equal(languageOf('Dockerfile')?.group, 'other');
  assert.equal(languageOf('src/App.TSX')?.group, 'components');
  assert.equal(languageOf('photo.png'), undefined);
  assert.equal(languageOf('LICENSE'), undefined);
});

test('a Flutter project keeps its code and leaves out tool folders and key files', () => {
  for (const path of ['lib/main.dart', 'android/app/build.gradle.kts', 'android/app/src/main/AndroidManifest.xml', 'ios/Runner/Info.plist', 'linux/CMakeLists.txt', 'pubspec.yaml'])
    assert.ok(wanted(path), path);
  for (const path of ['.dart_tool/package_config.json', 'ios/Pods/x.m', 'ios/Runner/GoogleService-Info.plist', 'android/key.properties', 'assets/logo.png'])
    assert.ok(!wanted(path), path);
});

test('folder entries in a zip are not counted as files', () => {
  assert.ok(!wanted(''));
  assert.ok(!wanted('lib/'));
  assert.ok(wanted('LICENSE'));
});
