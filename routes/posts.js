// Public Posts Routes (static JSON-backed)
const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');

const postsFile = path.join(__dirname, '..', 'data', 'posts.json');

function readPosts() {
  if (!fs.existsSync(postsFile)) return [];
  try {
    const raw = fs.readFileSync(postsFile, 'utf8');
    return JSON.parse(raw || '[]');
  } catch (err) {
    console.error('Error reading posts.json', err);
    return [];
  }
}

// GET /api/posts - danh sách public (chỉ hiển thị bài không bị ẩn)
router.get('/', (req, res) => {
  const posts = readPosts();
  // Lọc bỏ các bài viết bị ẩn
  const visiblePosts = posts.filter(p => !p.hidden);
  res.json({ success: true, posts: visiblePosts });
});

// GET /api/posts/:slug - chi tiết bài (chỉ hiển thị nếu không bị ẩn)
router.get('/:slug', (req, res) => {
  const posts = readPosts();
  const post = posts.find(p => p.slug === req.params.slug);
  if (!post) return res.status(404).json({ success: false, error: 'Không tìm thấy bài viết' });
  if (post.hidden) return res.status(404).json({ success: false, error: 'Bài viết không tồn tại' });
  res.json({ success: true, post });
});

module.exports = router;
