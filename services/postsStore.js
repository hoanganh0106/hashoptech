const fs = require('fs');
const path = require('path');

// Resolve posts storage file path
// Priority: env.POSTS_FILE -> env.DATA_DIR/posts.json -> repo data/posts.json
function resolvePostsFile() {
  const envFile = process.env.POSTS_FILE && process.env.POSTS_FILE.trim();
  if (envFile) {
    return path.resolve(envFile);
  }

  const dataDir = process.env.DATA_DIR && process.env.DATA_DIR.trim();
  if (dataDir) {
    return path.resolve(path.join(dataDir, 'posts.json'));
  }

  // default to repo data folder
  return path.join(__dirname, '..', 'data', 'posts.json');
}

const postsFile = resolvePostsFile();

function ensureDirExists(filePath) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function readPosts() {
  try {
    if (!fs.existsSync(postsFile)) {
      // Initialize empty file if not present
      ensureDirExists(postsFile);
      fs.writeFileSync(postsFile, '[]', 'utf8');
      return [];
    }
    const raw = fs.readFileSync(postsFile, 'utf8');
    return JSON.parse(raw || '[]');
  } catch (err) {
    console.error('Error reading posts file:', postsFile, err);
    return [];
  }
}

function writePosts(posts) {
  try {
    ensureDirExists(postsFile);
    fs.writeFileSync(postsFile, JSON.stringify(posts, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('Error writing posts file:', postsFile, err);
    return false;
  }
}

module.exports = {
  postsFile,
  readPosts,
  writePosts,
};
