// Admin Routes - MongoDB Version
const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const config = require('../config');
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const uploadPosts = require('../middleware/uploadPosts');
const fs = require('fs');
const path = require('path');

const postsFile = path.join(__dirname, '..', 'data', 'posts.json');

// Helper function to generate slug from Vietnamese text
function generateSlug(text) {
  return text
    .toLowerCase()
    .trim()
    // Convert Vietnamese characters
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Remove diacritics
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    // Remove special characters except spaces and hyphens
    .replace(/[^\w\s-]/g, '')
    // Replace spaces with hyphens
    .replace(/\s+/g, '-')
    // Replace multiple hyphens with single hyphen
    .replace(/-+/g, '-')
    // Remove leading/trailing hyphens
    .replace(/^-+|-+$/g, '');
}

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

function writePosts(posts) {
  const dir = path.dirname(postsFile);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(postsFile, JSON.stringify(posts, null, 2), 'utf8');
}

// Import Models
const User = require('../models/User');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Account = require('../models/Account');

/**
 * POST /api/admin/login - Đăng nhập admin
 */
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Thiếu thông tin đăng nhập' });
    }

    // Tìm user
    let user = await User.findOne({ username });
    
    // Nếu chưa có user nào, tạo admin mặc định
    if (!user) {
      const adminConfig = config.admin;
      user = new User({
        username: adminConfig.username,
        password: adminConfig.password,
        email: adminConfig.email,
        role: 'admin'
      });
      await user.save();
      console.log('✅ Đã tạo admin mặc định');
    }

    // Kiểm tra password
    const validPassword = await user.comparePassword(password);
    if (!validPassword) {
      return res.status(401).json({ error: 'Mật khẩu không đúng' });
    }

    // Tạo JWT token
    const token = jwt.sign(
      { id: user._id, username: user.username, isAdmin: true },
      config.jwtSecret,
      { expiresIn: '7d' }
    );

    res.json({
      success: true,
      token,
      admin: {
        id: user._id,
        username: user.username,
        email: user.email
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Lỗi đăng nhập' });
  }
});

/**
 * GET /api/admin/verify - Xác thực token
 */
router.get('/verify', authenticateToken, requireAdmin, (req, res) => {
  res.json({ 
    success: true, 
    user: req.user 
  });
});

/**
 * GET /api/admin/dashboard - Lấy thống kê dashboard
 */
router.get('/dashboard', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const [
      totalOrders,
      pendingOrders,
      paidOrders,
      totalProducts,
      availableAccounts
    ] = await Promise.all([
      Order.countDocuments(),
      Order.countDocuments({ paymentStatus: 'pending' }),
      Order.countDocuments({ paymentStatus: 'paid' }),
      Product.countDocuments({ isActive: true }),
      Account.countDocuments({ status: 'available' })
    ]);

    // Tính tổng doanh thu
    const revenueResult = await Order.aggregate([
      { $match: { paymentStatus: 'paid' } },
      { $group: { _id: null, total: { $sum: '$totalAmount' } } }
    ]);
    
    const totalRevenue = revenueResult.length > 0 ? revenueResult[0].total : 0;

    res.json({
      success: true,
      stats: {
        totalOrders,
        pendingOrders,
        paidOrders,
        totalRevenue,
        totalProducts,
        availableAccounts
      }
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).json({ error: 'Lỗi lấy thống kê' });
  }
});

/**
 * POST /api/admin/change-password - Đổi mật khẩu
 */
router.post('/change-password', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body;

    if (!oldPassword || !newPassword) {
      return res.status(400).json({ error: 'Thiếu thông tin' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'Mật khẩu mới phải có ít nhất 6 ký tự' });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'Không tìm thấy user' });
    }

    const validPassword = await user.comparePassword(oldPassword);
    if (!validPassword) {
      return res.status(401).json({ error: 'Mật khẩu cũ không đúng' });
    }

    user.password = newPassword;
    await user.save();

    res.json({ success: true, message: 'Đã đổi mật khẩu thành công' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ error: 'Lỗi cập nhật mật khẩu' });
  }
});

/**
 * GET /api/admin/posts/all - Lấy tất cả bài viết kể cả bị ẩn (admin only)
 */
router.get('/posts/all', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const posts = readPosts();
    res.json({ success: true, posts });
  } catch (error) {
    console.error('Get all posts error:', error);
    res.status(500).json({ error: 'Lỗi tải bài viết' });
  }
});

/**
 * POST /api/admin/posts/upload - Upload ảnh bài viết (admin only)
 */
router.post('/posts/upload', authenticateToken, requireAdmin, uploadPosts.single('image'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Không có file được upload' });
    }
    
    const imageUrl = `/uploads/posts/${req.file.filename}`;
    console.log('✅ Upload post image:', imageUrl);
    res.json({ success: true, imageUrl });
  } catch (error) {
    console.error('Upload posts error:', error);
    res.status(500).json({ error: 'Lỗi upload ảnh' });
  }
});

/**
 * POST /api/admin/posts - Tạo bài viết mới (admin only)
 * Body: { title, slug, date, excerpt, content, image }
 */
router.post('/posts', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { title, slug, date, excerpt, content, image } = req.body;
    if (!title || !content) return res.status(400).json({ error: 'Thiếu title hoặc content' });

    const posts = readPosts();
    
    // Auto-generate slug from title if not provided
    let finalSlug = slug && slug.trim() !== '' ? generateSlug(slug.trim()) : generateSlug(title);
    
    console.log('📝 Creating post with title:', title);
    console.log('🔗 Generated slug:', finalSlug);

    // Check if slug already exists
    if (posts.find(p => p.slug === finalSlug)) {
      // If slug exists, append a number
      let counter = 1;
      let newSlug = `${finalSlug}-${counter}`;
      while (posts.find(p => p.slug === newSlug)) {
        counter++;
        newSlug = `${finalSlug}-${counter}`;
      }
      finalSlug = newSlug;
      console.log('⚠️ Slug existed, using:', finalSlug);
    }

    const newPost = {
      slug: finalSlug,
      title: title.trim(),
      date: date || new Date().toISOString().slice(0,10),
      excerpt: excerpt || '',
      image: image || '',
      content: content,
      hidden: false // Mặc định bài viết hiển thị
    };

    posts.unshift(newPost); // đẩy lên đầu
    writePosts(posts);

    res.json({ success: true, post: newPost });
  } catch (error) {
    console.error('Create post error:', error);
    res.status(500).json({ error: 'Lỗi tạo bài viết' });
  }
});

/**
 * PUT /api/admin/posts/:slug - Cập nhật bài viết (admin only)
 */
router.put('/posts/:slug', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { slug } = req.params;
    const { title, newSlug, excerpt, content, image } = req.body;
    
    let posts = readPosts();
    const postIndex = posts.findIndex(p => p.slug === slug);
    
    if (postIndex === -1) {
      return res.status(404).json({ error: 'Không tìm thấy bài viết' });
    }
    
    // Generate clean slug if newSlug is provided
    let finalSlug = slug; // Keep old slug by default
    if (newSlug && newSlug.trim() !== '' && newSlug !== slug) {
      finalSlug = generateSlug(newSlug.trim());
      
      // Check if new slug already exists
      const existingPost = posts.find(p => p.slug === finalSlug && p.slug !== slug);
      if (existingPost) {
        return res.status(400).json({ error: 'Slug đã tồn tại' });
      }
    }
    
    // Cập nhật bài viết
    const updatedPost = {
      ...posts[postIndex],
      title: title || posts[postIndex].title,
      slug: finalSlug, // Use the finalSlug (cleaned or old)
      excerpt: excerpt !== undefined ? excerpt : posts[postIndex].excerpt,
      content: content || posts[postIndex].content,
      image: image !== undefined ? image : posts[postIndex].image,
      updatedAt: new Date().toISOString()
    };
    
    posts[postIndex] = updatedPost;
    writePosts(posts);
    
    res.json({ success: true, post: updatedPost, message: 'Đã cập nhật bài viết' });
  } catch (error) {
    console.error('Update post error:', error);
    res.status(500).json({ error: 'Lỗi cập nhật bài viết' });
  }
});

/**
 * DELETE /api/admin/posts/:slug - Xóa bài viết vĩnh viễn (admin only)
 */
router.delete('/posts/:slug', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { slug } = req.params;
    let posts = readPosts();
    
    const index = posts.findIndex(p => p.slug === slug);
    if (index === -1) {
      return res.status(404).json({ error: 'Không tìm thấy bài viết' });
    }
    
    // Xóa vĩnh viễn khỏi mảng
    posts.splice(index, 1);
    writePosts(posts);
    
    res.json({ success: true, message: 'Đã xóa bài viết vĩnh viễn' });
  } catch (error) {
    console.error('Delete post error:', error);
    res.status(500).json({ error: 'Lỗi xóa bài viết' });
  }
});

/**
 * PATCH /api/admin/posts/:slug/toggle-visibility - Ẩn/hiện bài viết (admin only)
 */
router.patch('/posts/:slug/toggle-visibility', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { slug } = req.params;
    let posts = readPosts();
    
    const post = posts.find(p => p.slug === slug);
    if (!post) {
      return res.status(404).json({ error: 'Không tìm thấy bài viết' });
    }
    
    post.hidden = !post.hidden;
    writePosts(posts);
    
    res.json({ success: true, post, message: post.hidden ? 'Đã ẩn bài viết' : 'Đã hiện bài viết' });
  } catch (error) {
    console.error('Toggle visibility error:', error);
    res.status(500).json({ error: 'Lỗi cập nhật trạng thái' });
  }
});

// Multer error handler middleware
router.use((err, req, res, next) => {
  if (err.name === 'MulterError') {
    console.error('Multer error:', err);
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File quá lớn! Kích thước tối đa là 5MB' });
    }
    return res.status(400).json({ error: 'Lỗi upload file: ' + err.message });
  }
  
  if (err.message && err.message.includes('Chỉ chấp nhận')) {
    return res.status(400).json({ error: err.message });
  }
  
  next(err);
});

module.exports = router;

