// Admin posts management
(async function(){
  // Wait until admin-script sets API_BASE and authToken
  function ready() {
    return window.API_BASE && window.authToken !== undefined;
  }

  function waitForReady(cb){
    if (ready()) return cb();
    const i = setInterval(() => { if(ready()){ clearInterval(i); cb(); } }, 100);
  }

  waitForReady(() => {
    const API = window.API_BASE;
    let token = window.authToken;

    const postsListEl = document.getElementById('postsList');
    const postFormContainer = document.getElementById('postFormContainer');
    const btnAddPost = document.getElementById('btnAddPost');
    const postForm = document.getElementById('postForm');
    const postImageInput = document.getElementById('postImageInput');
    const postImagePreview = document.getElementById('postImagePreview');

    async function loadPosts() {
      try {
        // Load ALL posts (including hidden) for admin
        const res = await fetch(`${API}/admin/posts/all`, {
          headers: { 'Authorization': 'Bearer ' + token }
        });
        
        // Fallback to public endpoint if admin endpoint doesn't exist yet
        const fallbackRes = !res.ok ? await fetch(`${API}/posts`) : res;
        const data = await fallbackRes.json();
        
        if (data.success) {
          renderPostsList(data.posts || []);
        } else {
          postsListEl.innerHTML = '<p>Không thể tải danh sách bài viết</p>';
        }
      } catch (err) {
        console.error('Load posts error', err);
        postsListEl.innerHTML = '<p>Lỗi tải bài viết</p>';
      }
    }

    async function deletePost(slug, title) {
      if (!confirm(`⚠️ XÓA VĨNH VIỄN bài viết "${title}"?\n\nHành động này KHÔNG THỂ HOÀN TÁC!\nNếu chỉ muốn ẩn tạm thời, hãy dùng nút "Ẩn".`)) {
        return;
      }
      
      try {
        const res = await fetch(`${API}/admin/posts/${slug}`, {
          method: 'DELETE',
          headers: { 'Authorization': 'Bearer ' + token }
        });
        
        const data = await res.json();
        if (data.success) {
          showNotification('✅ ' + (data.message || 'Đã xóa bài viết vĩnh viễn'), 'success');
          loadPosts();
        } else {
          showNotification('❌ Lỗi: ' + (data.error || 'Không thể xóa'), 'error');
        }
      } catch (err) {
        console.error('Delete post error', err);
        showNotification('❌ Lỗi xóa bài viết', 'error');
      }
    }
    
    async function toggleVisibility(slug, currentHidden) {
      try {
        const res = await fetch(`${API}/admin/posts/${slug}/toggle-visibility`, {
          method: 'PATCH',
          headers: { 'Authorization': 'Bearer ' + token }
        });
        
        const data = await res.json();
        if (data.success) {
          showNotification(data.message || (currentHidden ? '✅ Đã hiện bài viết' : '✅ Đã ẩn bài viết'), 'success');
          loadPosts();
        } else {
          showNotification('❌ Lỗi: ' + (data.error || 'Không thể cập nhật'), 'error');
        }
      } catch (err) {
        console.error('Toggle visibility error', err);
        showNotification('❌ Lỗi cập nhật trạng thái', 'error');
      }
    }

    function renderPostsList(posts) {
      if (!posts || posts.length === 0) {
        postsListEl.innerHTML = '<p>Chưa có bài viết nào</p>';
        return;
      }

      postsListEl.innerHTML = posts.map(p => {
        const hiddenBadge = p.hidden ? '<span style="background:#ef4444; color:white; padding:2px 8px; border-radius:4px; font-size:0.75rem; margin-left:8px;">ẨN</span>' : '';
        const hiddenStyle = p.hidden ? 'opacity:0.6; border-color:#fca5a5;' : '';
        
        return `
        <div style="border:1px solid #e6edf3; padding: 1rem; border-radius:8px; margin-bottom:0.75rem; display:flex; gap:1rem; align-items:center; ${hiddenStyle}">
          <div style="width:120px; height:80px; flex:0 0 120px; overflow:hidden; border-radius:6px; background:#f7fafc; display:flex; align-items:center; justify-content:center;">
            ${p.image ? `<img src="${p.image}" style="max-width:100%; height:auto;">` : '<i class="fas fa-image" style="color:#9ca3af;font-size:1.5rem"></i>'}
          </div>
          <div style="flex:1;">
            <h4 style="margin:0 0 4px 0">${p.title}${hiddenBadge}</h4>
            <p style="margin:0; color:#666; font-size:0.9rem">${p.excerpt || ''}</p>
            <div style="margin-top:6px; display:flex; gap:8px; flex-wrap:wrap;">
              <a class="btn btn-secondary" href="/posts.html?post=${encodeURIComponent(p.slug)}" target="_blank" style="font-size:0.85rem; padding:0.4rem 0.8rem;">
                <i class="fas fa-eye"></i> Xem
              </a>
              <button class="btn ${p.hidden ? 'btn-primary' : 'btn-secondary'}" onclick="window.togglePostVisibility('${p.slug}', ${p.hidden})" style="font-size:0.85rem; padding:0.4rem 0.8rem;">
                <i class="fas fa-${p.hidden ? 'eye' : 'eye-slash'}"></i> ${p.hidden ? 'Hiện' : 'Ẩn'}
              </button>
              <button class="btn" onclick="window.deletePost('${p.slug}', '${p.title.replace(/'/g, "\\'")}');" style="font-size:0.85rem; padding:0.4rem 0.8rem; background:#ef4444; color:white;">
                <i class="fas fa-trash"></i> Xóa
              </button>
            </div>
          </div>
        </div>
      `}).join('');
    }
    
    // Expose functions to global scope for onclick handlers
    window.deletePost = deletePost;
    window.togglePostVisibility = toggleVisibility;

    btnAddPost.addEventListener('click', () => {
      postFormContainer.style.display = 'block';
      window.scrollTo({ top: postFormContainer.offsetTop - 20, behavior: 'smooth' });
    });

    document.getElementById('btnCancelPost').addEventListener('click', () => {
      postForm.reset();
      postImagePreview.innerHTML = '';
      postFormContainer.style.display = 'none';
    });

    // Handle image preview and upload on selection
    let uploadedImageUrl = '';
    postImageInput.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      // Preview
      const url = URL.createObjectURL(file);
      postImagePreview.innerHTML = `<img src="${url}" style="max-width:200px; height:auto; border-radius:6px;">`;

      // Upload
      const fd = new FormData();
      fd.append('image', file);

      try {
        const res = await fetch(`${API}/admin/posts/upload`, {
          method: 'POST',
          headers: { 'Authorization': 'Bearer ' + token },
          body: fd
        });
        const data = await res.json();
        if (data.success && data.imageUrl) {
          uploadedImageUrl = data.imageUrl;
          showNotification('✅ Upload ảnh thành công', 'success');
        } else {
          showNotification('❌ Lỗi upload ảnh: ' + (data.error || 'Unknown'), 'error');
        }
      } catch (err) {
        console.error('Upload error', err);
        showNotification('❌ Lỗi upload ảnh', 'error');
      }
    });

    postForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = document.getElementById('postTitle').value.trim();
      const slug = document.getElementById('postSlug').value.trim();
      const excerpt = document.getElementById('postExcerpt').value.trim();
      
      // Get content from TinyMCE editor
      const content = tinymce.get('postContent') ? tinymce.get('postContent').getContent() : document.getElementById('postContent').value.trim();

      if (!title || !content) {
        showNotification('Vui lòng nhập tiêu đề và nội dung', 'error');
        return;
      }

      const payload = { title, slug, excerpt, content, image: uploadedImageUrl };

      try {
        const res = await fetch(`${API}/admin/posts`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + token
          },
          body: JSON.stringify(payload)
        });

        const data = await res.json();
        if (data.success) {
          showNotification('✅ Đã tạo bài viết', 'success');
          postForm.reset();
          postImagePreview.innerHTML = '';
          uploadedImageUrl = '';
          postFormContainer.style.display = 'none';
          
          // Reset TinyMCE editor if exists
          if (tinymce.get('postContent')) {
            tinymce.get('postContent').setContent('');
          }
          
          loadPosts();
        } else {
          showNotification('❌ Lỗi: ' + (data.error || 'Không thể tạo bài'), 'error');
        }
      } catch (err) {
        console.error('Create post error', err);
        showNotification('❌ Lỗi tạo bài viết', 'error');
      }
    });

    // Initial load
    loadPosts();
    
    // Initialize TinyMCE editor after DOM is ready
    setTimeout(() => {
      if (typeof tinymce !== 'undefined') {
        tinymce.init({
          selector: '#postContent',
          height: 400,
          menubar: false,
          plugins: [
            'advlist', 'autolink', 'lists', 'link', 'image', 'charmap', 'preview',
            'anchor', 'searchreplace', 'visualblocks', 'code', 'fullscreen',
            'insertdatetime', 'media', 'table', 'help', 'wordcount'
          ],
          toolbar: 'undo redo | blocks | bold italic underline strikethrough | alignleft aligncenter alignright alignjustify | bullist numlist outdent indent | link image media | removeformat code fullscreen',
          content_style: 'body { font-family:Helvetica,Arial,sans-serif; font-size:14px }',
          images_upload_handler: async (blobInfo, progress) => {
            return new Promise(async (resolve, reject) => {
              const formData = new FormData();
              formData.append('image', blobInfo.blob(), blobInfo.filename());
              
              try {
                const res = await fetch(`${API}/admin/posts/upload`, {
                  method: 'POST',
                  headers: { 'Authorization': 'Bearer ' + token },
                  body: formData
                });
                
                const data = await res.json();
                if (data.success && data.imageUrl) {
                  resolve(window.location.origin + data.imageUrl);
                } else {
                  reject('Upload failed: ' + (data.error || 'Unknown error'));
                }
              } catch (err) {
                reject('Upload error: ' + err.message);
              }
            });
          },
          automatic_uploads: true,
          file_picker_types: 'image',
          skin: localStorage.getItem('darkMode') === 'enabled' ? 'oxide-dark' : 'oxide',
          content_css: localStorage.getItem('darkMode') === 'enabled' ? 'dark' : 'default'
        });
      }
    }, 500);
  });
})();
