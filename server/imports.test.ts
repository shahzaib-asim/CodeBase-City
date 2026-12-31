import assert from 'node:assert/strict';
import test from 'node:test';
import { findImports, resolve, specifiers } from './imports.ts';

test('finds every kind of import', () => {
  const code = `import a from './a'; export * from './b'; const c = require('./c'); const d = () => import('./d'); import type { E } from './e';`;
  assert.deepEqual(specifiers(code, 'x.ts').sort(), ['./a', './b', './c', './d', './e']);
});

test('resolves relative paths and ignores packages', () => {
  const paths = new Map(['index.js', 'lib/a.ts', 'lib/util/index.js'].map((p, i) => [p, i]));
  assert.equal(resolve('lib/b.ts', './a.js', paths), 1);
  assert.equal(resolve('lib/b.ts', './util', paths), 2);
  assert.equal(resolve('lib/util/x.js', '../../', paths), 0);
  assert.equal(resolve('lib/b.ts', 'express', paths), undefined);
  assert.equal(resolve('index.js', '../outside', paths), undefined);
});

test('builds edges once each and survives broken files', () => {
  const files: Record<string, string> = { 'a.js': "require('./b'); require('./b')", 'b.js': '{{{ not code' };
  assert.deepEqual(findImports(Object.keys(files), (p) => new TextEncoder().encode(files[p])), [[0, 1]]);
});

const edges = (files: Record<string, string>) => {
  const paths = Object.keys(files);
  return findImports(paths, (p) => new TextEncoder().encode(files[p])).map(([a, b]) => `${paths[a]} > ${paths[b]}`).sort();
};

test('Python imports, absolute, relative and from a subfolder', () => {
  assert.deepEqual(edges({
    'backend/app/views.py': 'from . import forms\nfrom .models import (\n  Item,  # one\n  Box,\n)\nfrom app.util import helper\nimport os, django.db',
    'backend/app/forms.py': '', 'backend/app/models.py': '', 'backend/app/util.py': 'def helper(): pass', 'backend/app/__init__.py': '',
  }), ['backend/app/views.py > backend/app/forms.py', 'backend/app/views.py > backend/app/models.py', 'backend/app/views.py > backend/app/util.py']);
});

test('Dart, C++ and Java imports', () => {
  assert.deepEqual(edges({
    'app/pubspec.yaml': 'name: shop\n', 'app/lib/main.dart': "import 'package:shop/home.dart';\nimport 'src/a.dart';\nimport 'package:flutter/material.dart';",
    'app/lib/home.dart': '', 'app/lib/src/a.dart': '',
    'cpp/main.cpp': '#include <vector>\n#include "util.h"', 'cpp/util.h': '',
    'j/com/x/Main.java': 'import com.x.Thing;\nimport java.util.List;', 'j/com/x/Thing.java': '',
  }), ['app/lib/main.dart > app/lib/home.dart', 'app/lib/main.dart > app/lib/src/a.dart', 'cpp/main.cpp > cpp/util.h', 'j/com/x/Main.java > j/com/x/Thing.java']);
});

test('Go, Rust, PHP, Ruby, C#, Swift, styles, pages and Vue', () => {
  assert.deepEqual(edges({
    'go/go.mod': 'module example.com/app\n', 'go/main.go': 'import (\n\t"fmt"\n\t"example.com/app/store"\n)', 'go/store/db.go': 'package store',
    'rs/Cargo.toml': '', 'rs/src/main.rs': 'mod net;\nuse crate::net::Client;', 'rs/src/net.rs': 'pub struct Client;',
    'php/index.php': "<?php require_once __DIR__ . '/lib/db.php';\nuse App\\Models\\User;", 'php/lib/db.php': '', 'php/app/Models/User.php': '',
    'rb/app.rb': 'require_relative "item"\nItem.where(1)', 'rb/item.rb': 'class Item\nend',
    'cs/Program.cs': '// Ghost\nvar s = new OrderService();', 'cs/OrderService.cs': 'public class OrderService {}',
    'sw/View.swift': 'let m: Basket = Basket()', 'sw/Basket.swift': 'struct Basket {}',
    'web/main.scss': "@use 'theme';", 'web/_theme.scss': '', 'web/index.html': '<script src="./app.js"></script>', 'web/app.js': '',
    'v/src/App.vue': "<script setup>import C from '@/Card.vue'</script>", 'v/src/Card.vue': '',
  }), [
    'cs/Program.cs > cs/OrderService.cs', 'go/main.go > go/store/db.go', 'php/index.php > php/app/Models/User.php', 'php/index.php > php/lib/db.php',
    'rb/app.rb > rb/item.rb', 'rs/src/main.rs > rs/src/net.rs', 'sw/View.swift > sw/Basket.swift', 'v/src/App.vue > v/src/Card.vue',
    'web/index.html > web/app.js', 'web/main.scss > web/_theme.scss',
  ]);
});
