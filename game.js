// 极简Three.js核心 无冗余 本地必运行
var scene, camera, renderer, score=0;
var targets = [], keys={w:false,a:false,s:false,d:false, ' ':false, c:false};
var mouseX=0, mouseY=0;

// 游戏状态管理
var isGameRunning = false; // 初始状态为false，等待玩家点击开始
var isPaused = false;

// 音效系统
var audioContext = null;
var soundEnabled = true;

// 下蹲相关变量
var isCrouching = false;
var standingHeight = 2;
var crouchingHeight = 1;

// 血量相关变量
var playerHealth = 100;
var maxPlayerHealth = 100;

// 跳跃相关变量
var isJumping = false;
var jumpVelocity = 0;
var jumpPower = 0.5; // 降低跳跃力度，使跳跃高度适中
var gravity = 0.03;

// 疾跑相关变量
var isSprinting = false;
var normalSpeed = 0.15;
var sprintSpeed = 0.3;

// 敌人相关变量
var enemies = [];
var enemySpeed = 0.05;
var enemyBullets = [];

// 障碍物相关变量
var obstacles = [];

// 子弹相关变量
var bullets = [];
var bulletSpeed = 2;
var bulletLife = 3; // 子弹存在时间（秒）

// 更新玩家血量显示
function updatePlayerHealth() {
    const healthPercent = (playerHealth / maxPlayerHealth) * 100;
    const healthBar = document.getElementById('health-bar');
    healthBar.style.width = healthPercent + '%';
    
    // 更新颜色
    if (healthPercent > 60) {
        healthBar.style.backgroundColor = 'green';
    } else if (healthPercent > 30) {
        healthBar.style.backgroundColor = 'yellow';
    } else {
        healthBar.style.backgroundColor = 'red';
    }
}

// 内存管理：正确释放Three.js对象资源
function disposeObject(obj) {
    if (!obj) return;
    
    // 递归处理所有子对象
    obj.traverse((child) => {
        if (child instanceof THREE.Mesh) {
            // 释放几何体
            if (child.geometry) {
                child.geometry.dispose();
            }
            // 释放材质
            if (child.material) {
                if (Array.isArray(child.material)) {
                    child.material.forEach(material => material.dispose());
                } else {
                    child.material.dispose();
                }
            }
        }
    });
}

// 初始化音效系统
function initAudio() {
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioContext = new AudioContext();
        console.log('音效系统初始化成功');
    } catch (e) {
        console.error('音效系统初始化失败:', e);
        soundEnabled = false;
    }
}

// 播放射击音效
function playShootSound() {
    if (!soundEnabled || !audioContext) return;
    
    // 解锁AudioContext（如果是第一次）
    if (audioContext.state === 'suspended') {
        audioContext.resume();
    }
    
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    
    // 创建射击声：快速的频率变化
    oscillator.type = 'sawtooth';
    oscillator.frequency.setValueAtTime(150, audioContext.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(80, audioContext.currentTime + 0.1);
    
    // 音量包络
    gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.1);
    
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.1);
}

// 播放击中音效
function playHitSound() {
    if (!soundEnabled || !audioContext) return;
    
    if (audioContext.state === 'suspended') {
        audioContext.resume();
    }
    
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    
    // 创建击中声：短促的高频音
    oscillator.type = 'square';
    oscillator.frequency.setValueAtTime(800, audioContext.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(400, audioContext.currentTime + 0.05);
    
    // 音量包络
    gainNode.gain.setValueAtTime(0.2, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.05);
    
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.05);
}

// 播放受伤音效
function playHurtSound() {
    if (!soundEnabled || !audioContext) return;
    
    if (audioContext.state === 'suspended') {
        audioContext.resume();
    }
    
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    
    // 创建受伤声：低频的震动声
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(150, audioContext.currentTime);
    oscillator.frequency.linearRampToValueAtTime(100, audioContext.currentTime + 0.2);
    
    // 音量包络
    gainNode.gain.setValueAtTime(0.4, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.2);
    
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.2);
}

// 播放敌人射击音效
function playEnemyShootSound() {
    if (!soundEnabled || !audioContext) return;
    
    if (audioContext.state === 'suspended') {
        audioContext.resume();
    }
    
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    
    // 创建敌人射击声：不同频率的锯齿波
    oscillator.type = 'sawtooth';
    oscillator.frequency.setValueAtTime(200, audioContext.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(100, audioContext.currentTime + 0.08);
    
    // 音量包络
    gainNode.gain.setValueAtTime(0.2, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.08);
    
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.08);
}

// 初始化 强制亮屏 绝不黑屏
function init() {
    // 检查Three.js是否加载成功
    if (typeof THREE === 'undefined') {
        console.error('Three.js加载失败！');
        return;
    }
    
    // 初始化音效系统
    initAudio();
    
    // 更新玩家初始血量
    updatePlayerHealth();
    
    // 场景+蓝天背景 兜底不黑屏
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87CEEB);

    // 相机 固定视角 一打开就见靶子
    camera = new THREE.PerspectiveCamera(75, window.innerWidth/window.innerHeight, 0.1, 200);
    camera.position.set(0, 2, 6);
    camera.lookAt(0, 0, 0);

    // 渲染器 强制渲染 解决黑屏
    renderer = new THREE.WebGLRenderer({antialias:true});
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0x87CEEB);
    document.body.appendChild(renderer.domElement);

    // 光照 必加 物体清晰可见
    scene.add(new THREE.AmbientLight(0xffffff, 0.8));
    let light = new THREE.DirectionalLight(0xffffff, 0.9);
    light.position.set(8,12,8);
    scene.add(light);

    // 绿地+红靶子+障碍物+敌人 画面直接有内容
    createGround();
    createTargets();
    createObstacles();
    createEnemies();
    createGun(); // 添加枪械模型
    // 绑定操控 无解锁 直接用
    bindControls();
    // 持续渲染 不黑屏
    animate();
    
    console.log('游戏初始化完成');
}

// 绿色地面 防空屏
function createGround() {
    let ground = new THREE.Mesh(
        new THREE.PlaneGeometry(100,100),
        new THREE.MeshBasicMaterial({color:0x2ECC71})
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    scene.add(ground);
}

// 红色靶子 射击目标
function createTargets() {
    let posList = [[6,0.5,0],[0,0.5,6],[-6,0.5,0],[0,0.5,-6],[4,0.5,4],[-4,0.5,-4]];
    posList.forEach(pos => {
        let target = new THREE.Mesh(
            new THREE.BoxGeometry(1,1,1),
            new THREE.MeshBasicMaterial({color:0xE74C3C})
        );
        target.position.set(pos[0], pos[1], pos[2]);
        scene.add(target);
        targets.push({mesh:target, color:0xE74C3C});
    });
}

// 创建障碍物 增加环境复杂度
function createObstacles() {
    // 随机生成10-15个障碍物
    const obstacleCount = Math.floor(Math.random() * 6) + 10;
    
    for (let i = 0; i < obstacleCount; i++) {
        // 随机位置（在-15到15之间）
        const posX = (Math.random() * 30) - 15;
        const posZ = (Math.random() * 30) - 15;
        
        // 确保障碍物不会生成在玩家初始位置附近
        if (Math.abs(posX) < 5 && Math.abs(posZ) < 5) {
            continue;
        }
        
        // 创建不同大小的障碍物
        const size = 1 + Math.random() * 2;
        let obstacle = new THREE.Mesh(
            new THREE.BoxGeometry(size, size, size),
            new THREE.MeshBasicMaterial({color: 0x8B4513}) // 棕色障碍物
        );
        obstacle.position.set(posX, size/2, posZ); // 确保障碍物底部在地面上
        scene.add(obstacle);
        
        // 存储障碍物用于碰撞检测
        obstacles.push({
            mesh: obstacle,
            size: size
        });
    }
}

// 创建简单的人形敌人模型
function createHumanoidEnemy(pos) {
    // 创建敌人组
    const enemyGroup = new THREE.Group();
    enemyGroup.position.set(pos[0], pos[1] + 0.7, pos[2]); // 调整敌人整体位置，使腿部在地面上
    
    // 身体（圆柱体）
    const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.4, 1.2, 8),
        new THREE.MeshBasicMaterial({color: 0x0000FF}) // 蓝色身体
    );
    body.position.y = 0.6;
    enemyGroup.add(body);
    
    // 头部（球体）
    const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.25, 8, 8),
        new THREE.MeshBasicMaterial({color: 0x3498db}) // 浅蓝色头部
    );
    head.position.y = 1.4;
    enemyGroup.add(head);
    
    // 手臂
    const leftArm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.1, 0.8, 6),
        new THREE.MeshBasicMaterial({color: 0x0000FF})
    );
    leftArm.position.set(-0.4, 0.9, 0);
    leftArm.rotation.z = Math.PI / 4;
    enemyGroup.add(leftArm);
    
    const rightArm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.1, 0.8, 6),
        new THREE.MeshBasicMaterial({color: 0x0000FF})
    );
    rightArm.position.set(0.4, 0.9, 0);
    rightArm.rotation.z = -Math.PI / 4;
    enemyGroup.add(rightArm);
    
    // 腿部 - 修正位置使其接触地面
    const leftLeg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.15, 0.7, 6),
        new THREE.MeshBasicMaterial({color: 0x0000FF})
    );
    leftLeg.position.set(-0.15, -0.65, 0); // 调整Y轴位置使腿部接触地面
    enemyGroup.add(leftLeg);
    
    const rightLeg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.15, 0.7, 6),
        new THREE.MeshBasicMaterial({color: 0x0000FF})
    );
    rightLeg.position.set(0.15, -0.65, 0); // 调整Y轴位置使腿部接触地面
    enemyGroup.add(rightLeg);
    
    return enemyGroup;
}

// 创建敌人 AI
function createEnemies() {
    let enemyPositions = [
        [10, 0, 10], [-10, 0, -10],
        [12, 0, -8], [-12, 0, 8]
    ];
    
    enemyPositions.forEach(pos => {
        const enemyGroup = createHumanoidEnemy(pos);
        scene.add(enemyGroup);
        
        // 创建血量显示面板
        const healthBar = document.createElement('div');
        healthBar.className = 'enemy-health';
        healthBar.style.position = 'absolute';
        healthBar.style.width = '40px';
        healthBar.style.height = '6px';
        healthBar.style.backgroundColor = 'red';
        healthBar.style.borderRadius = '3px';
        healthBar.style.zIndex = '1000';
        healthBar.style.display = 'none';
        document.body.appendChild(healthBar);
        
        enemies.push({
            mesh: enemyGroup,
            health: 3,
            maxHealth: 3,
            speed: enemySpeed,
            targetPosition: new THREE.Vector3(),
            healthBar: healthBar,
            attackCooldown: 0
        });
    });
}

// 创建简单枪械模型
function createGun() {
    const gunGroup = new THREE.Group();
    
    // 枪身
    const gunBody = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.08, 0.6),
        new THREE.MeshBasicMaterial({color: 0x333333})
    );
    gunBody.position.set(0.25, -0.2, -0.5); // 调整枪械位置，使其在右下方可见
    gunGroup.add(gunBody);
    
    // 枪口
    const gunBarrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 0.4),
        new THREE.MeshBasicMaterial({color: 0x555555})
    );
    gunBarrel.rotation.x = Math.PI / 2; // 旋转圆柱体使其水平
    gunBarrel.position.set(0.25, -0.2, -0.9); // 调整枪口位置
    gunGroup.add(gunBarrel);
    
    // 枪托
    const gunStock = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.1, 0.35),
        new THREE.MeshBasicMaterial({color: 0x663300})
    );
    gunStock.position.set(0.25, -0.15, -0.2); // 调整枪托位置
    gunGroup.add(gunStock);
    
    // 握把
    const gunGrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.15, 0.08),
        new THREE.MeshBasicMaterial({color: 0x444444})
    );
    gunGrip.position.set(0.25, -0.35, -0.3); // 调整握把位置
    gunGroup.add(gunGrip);
    
    // 将枪械添加到相机
    camera.add(gunGroup);
    
    // 确保枪械在相机前面渲染（设置渲染顺序）
    gunGroup.traverse((child) => {
        if (child instanceof THREE.Mesh) {
            child.renderOrder = 999;
        }
    });
}

// 性能优化：使用节流减少血量条更新频率
let lastHealthBarUpdate = 0;
const HEALTH_BAR_UPDATE_INTERVAL = 50; // 每50ms更新一次血量条（20fps）

// 更新敌人血量显示
function updateEnemyHealthBars() {
    // 节流：减少更新频率以提高性能
    const now = Date.now();
    if (now - lastHealthBarUpdate < HEALTH_BAR_UPDATE_INTERVAL) {
        return;
    }
    lastHealthBarUpdate = now;
    
    enemies.forEach(enemy => {
        // 跳过已死亡的敌人
        if (enemy.health <= 0) {
            if (enemy.healthBar && enemy.healthBar.parentNode) {
                enemy.healthBar.style.display = 'none';
            }
            return;
        }
        
        // 检查血量条是否还存在
        if (!enemy.healthBar || !enemy.healthBar.parentNode) {
            return;
        }
        
        // 计算敌人在屏幕上的位置
        const enemyPos = enemy.mesh.position.clone();
        enemyPos.y += 1.8; // 显示在敌人头部上方
        
        const screenPos = enemyPos.project(camera);
        const x = (screenPos.x + 1) / 2 * window.innerWidth;
        const y = (1 - screenPos.y) / 2 * window.innerHeight;
        
        // 更新血量条位置和宽度
        if (screenPos.z < 1 && screenPos.x >= -1 && screenPos.x <= 1 && screenPos.y >= -1 && screenPos.y <= 1) {
            enemy.healthBar.style.display = 'block';
            enemy.healthBar.style.left = (x - 20) + 'px';
            enemy.healthBar.style.top = (y - 10) + 'px';
            enemy.healthBar.style.width = (enemy.health / enemy.maxHealth * 40) + 'px';
        } else {
            enemy.healthBar.style.display = 'none';
        }
    });
}

// 敌人AI移动逻辑 - 带避障功能
function updateEnemies() {
    enemies.forEach(enemy => {
        // 检查敌人是否已经死亡
        if (enemy.health <= 0) {
            return; // 如果敌人已死亡，不再执行任何操作
        }
        
        // 简单追踪玩家
        enemy.targetPosition.copy(camera.position);
        enemy.targetPosition.y = enemy.mesh.position.y; // 保持同一高度
        
        // 计算与玩家的距离
        const distanceToPlayer = enemy.mesh.position.distanceTo(camera.position);
        
        // 攻击冷却减少
        if (enemy.attackCooldown > 0) {
            enemy.attackCooldown -= 0.016; // 基于60fps
        }
        
        // 计算朝向玩家的方向
        const directionToPlayer = new THREE.Vector3()
            .subVectors(camera.position, enemy.mesh.position)
            .normalize();
        
        // 检查前方是否有障碍物
        const obstacleAhead = checkObstacleAhead(enemy, directionToPlayer);
        
        // 保持距离（最小3米，最大10米）
        if (distanceToPlayer < 3) {
            // 远离玩家
            const directionAway = new THREE.Vector3()
                .subVectors(enemy.mesh.position, camera.position)
                .normalize();
            
            // 如果后方有障碍物，尝试避障
            if (checkObstacleAhead(enemy, directionAway)) {
                const avoidDirection = getAvoidDirection(enemy, directionAway);
                enemy.mesh.position.add(avoidDirection.multiplyScalar(enemy.speed));
            } else {
                enemy.mesh.position.add(directionAway.multiplyScalar(enemy.speed));
            }
        } else if (distanceToPlayer < 10) {
            // 接近玩家但保持安全距离
            if (obstacleAhead) {
                // 前方有障碍物，尝试避障
                const avoidDirection = getAvoidDirection(enemy, directionToPlayer);
                enemy.mesh.position.add(avoidDirection.multiplyScalar(enemy.speed));
            } else {
                enemy.mesh.position.add(directionToPlayer.multiplyScalar(enemy.speed));
            }
        }
        
        // 如果在攻击范围内且冷却结束，攻击玩家
        if (distanceToPlayer < 8 && enemy.attackCooldown <= 0) {
            enemyShoot(enemy);
            enemy.attackCooldown = 2; // 2秒冷却
        }
    });
    
    // 更新敌人血量显示
    updateEnemyHealthBars();
}

// 检查敌人前方是否有障碍物
function checkObstacleAhead(enemy, direction) {
    const checkDistance = 2; // 检查前方2米
    const enemyRadius = 0.5;
    
    // 计算检查点位置
    const checkPoint = enemy.mesh.position.clone().add(direction.clone().multiplyScalar(checkDistance));
    
    for (let obstacle of obstacles) {
        const obstaclePos = obstacle.mesh.position;
        const obstacleHalfSize = obstacle.size / 2;
        
        // 计算检查点包围盒
        const checkMinX = checkPoint.x - enemyRadius;
        const checkMaxX = checkPoint.x + enemyRadius;
        const checkMinZ = checkPoint.z - enemyRadius;
        const checkMaxZ = checkPoint.z + enemyRadius;
        
        // 计算障碍物包围盒
        const obstacleMinX = obstaclePos.x - obstacleHalfSize;
        const obstacleMaxX = obstaclePos.x + obstacleHalfSize;
        const obstacleMinZ = obstaclePos.z - obstacleHalfSize;
        const obstacleMaxZ = obstaclePos.z + obstacleHalfSize;
        
        // AABB碰撞检测
        if (checkMinX < obstacleMaxX && checkMaxX > obstacleMinX &&
            checkMinZ < obstacleMaxZ && checkMaxZ > obstacleMinZ) {
            return true; // 前方有障碍物
        }
    }
    
    return false; // 前方无障碍物
}

// 获取避障方向
function getAvoidDirection(enemy, originalDirection) {
    // 尝试向左或向右移动
    const leftDirection = new THREE.Vector3(-originalDirection.z, 0, originalDirection.x).normalize();
    const rightDirection = new THREE.Vector3(originalDirection.z, 0, -originalDirection.x).normalize();
    
    // 检查左侧是否有障碍物
    if (!checkObstacleAhead(enemy, leftDirection)) {
        return leftDirection;
    }
    
    // 检查右侧是否有障碍物
    if (!checkObstacleAhead(enemy, rightDirection)) {
        return rightDirection;
    }
    
    // 如果两侧都有障碍物，尝试向后移动
    return originalDirection.clone().negate();
}

// 敌人射击函数
function enemyShoot(enemy) {
    const bullet = new THREE.Mesh(
        new THREE.SphereGeometry(0.05, 8, 8),
        new THREE.MeshBasicMaterial({color: 0xFF0000}) // 红色敌人子弹
    );
    
    const direction = new THREE.Vector3()
        .subVectors(camera.position, enemy.mesh.position)
        .normalize();
    
    // 从敌人武器位置发射
    const weaponPos = new THREE.Vector3(0.4, 0.9, 0);
    const worldWeaponPos = weaponPos.applyMatrix4(enemy.mesh.matrixWorld);
    
    bullet.position.copy(worldWeaponPos);
    bullet.position.add(direction.multiplyScalar(0.5));
    
    scene.add(bullet);
    
    enemyBullets.push({
        mesh: bullet,
        direction: direction,
        life: bulletLife
    });
    
    // 播放敌人射击音效
    playEnemyShootSound();
}

// 更新敌人子弹
function updateEnemyBullets() {
    enemyBullets = enemyBullets.filter(bullet => {
        // 更新位置
        bullet.mesh.position.add(bullet.direction.multiplyScalar(bulletSpeed * 0.8));
        
        // 减少生命值
        bullet.life -= 0.016; // 基于60fps
        
        // 检查是否击中玩家
        const distance = bullet.mesh.position.distanceTo(camera.position);
        if (distance < 0.5) {
            playerHealth -= 10;
            updatePlayerHealth();
            
            // 播放受伤音效
            playHurtSound();
            
            // 增强的玩家受伤反馈：红色闪烁 + 屏幕震动
            const damageOverlay = document.getElementById('damage-overlay');
            if (damageOverlay) {
                damageOverlay.style.backgroundColor = 'rgba(255, 0, 0, 0.3)';
                damageOverlay.style.opacity = '1';
                
                // 屏幕震动效果
                document.body.style.transform = `translate(${(Math.random() - 0.5) * 10}px, ${(Math.random() - 0.5) * 10}px)`;
                
                setTimeout(() => {
                    damageOverlay.style.opacity = '0';
                    document.body.style.transform = '';
                }, 150);
            }
            
            // 移除子弹
            bullet.life = 0;
        }
        
        // 检查是否击中障碍物 - 使用AABB精确碰撞检测
        obstacles.forEach(obstacle => {
            const obstaclePos = obstacle.mesh.position;
            const obstacleHalfSize = obstacle.size / 2;
            const bulletRadius = 0.05;
            
            // 计算子弹包围盒
            const bulletMinX = bullet.mesh.position.x - bulletRadius;
            const bulletMaxX = bullet.mesh.position.x + bulletRadius;
            const bulletMinY = bullet.mesh.position.y - bulletRadius;
            const bulletMaxY = bullet.mesh.position.y + bulletRadius;
            const bulletMinZ = bullet.mesh.position.z - bulletRadius;
            const bulletMaxZ = bullet.mesh.position.z + bulletRadius;
            
            // 计算障碍物包围盒
            const obstacleMinX = obstaclePos.x - obstacleHalfSize;
            const obstacleMaxX = obstaclePos.x + obstacleHalfSize;
            const obstacleMinY = obstaclePos.y - obstacleHalfSize;
            const obstacleMaxY = obstaclePos.y + obstacleHalfSize;
            const obstacleMinZ = obstaclePos.z - obstacleHalfSize;
            const obstacleMaxZ = obstaclePos.z + obstacleHalfSize;
            
            // AABB碰撞检测
            if (bulletMinX < obstacleMaxX && bulletMaxX > obstacleMinX &&
                bulletMinY < obstacleMaxY && bulletMaxY > obstacleMinY &&
                bulletMinZ < obstacleMaxZ && bulletMaxZ > obstacleMinZ) {
                // 移除子弹
                bullet.life = 0;
            }
        });
        
        // 如果子弹生命结束，从场景中移除
        if (bullet.life <= 0) {
            scene.remove(bullet.mesh);
            return false;
        }
        
        return true;
    });
}

// 核心：无解锁操控 解决解锁失败+黑屏
function bindControls() {
    // 鼠标直接控视角 不用解锁 点不点击都能用
    
    // 捕获鼠标并隐藏
    document.addEventListener('click', function() {
        if (isGameRunning && !isPaused) {
            renderer.domElement.requestPointerLock();
        }
    });
    
    // ESC键暂停/继续游戏
    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape') {
            if (isGameRunning) {
                if (isPaused) {
                    resumeGame();
                } else {
                    pauseGame();
                }
            }
        }
    });
    
    // 鼠标移动改变视角
    document.addEventListener('mousemove', function(e) {
        // 只有在鼠标捕获状态下才响应
        if (document.pointerLockElement === renderer.domElement) {
            const deltaX = e.movementX * 0.005;
            const deltaY = e.movementY * 0.005;
            
            // 反转鼠标方向，使视角移动与鼠标移动一致
            mouseX -= deltaX;
            mouseY += deltaY;
            mouseY = Math.max(-1.2, Math.min(1.2, mouseY)); // 限制上下视角
        }
    });
    
    // 鼠标左键射击
    document.addEventListener('mousedown', function(e) {
        if (e.button === 0) {
            shoot();
        }
    });

    // WASD移动按键 - 修复Shift+WASD问题
    document.addEventListener('keydown', function(e) {
        // 处理字母键
        if (['w', 'a', 's', 'd'].includes(e.key.toLowerCase())) {
            keys[e.key.toLowerCase()] = true;
        }
        
        // 处理特殊键
        if (e.key === ' ') {
            keys[' '] = true;
        }
        if (e.key.toLowerCase() === 'c') {
            keys['c'] = true;
        }
        
        // 单独处理Shift键
        if (e.shiftKey) {
            isSprinting = true;
        }
    });
    
    document.addEventListener('keyup', function(e) {
        // 处理字母键
        if (['w', 'a', 's', 'd'].includes(e.key.toLowerCase())) {
            keys[e.key.toLowerCase()] = false;
        }
        
        // 处理特殊键
        if (e.key === ' ') {
            keys[' '] = false;
        }
        if (e.key.toLowerCase() === 'c') {
            keys['c'] = false;
        }
        
        // 单独处理Shift键
        if (!e.shiftKey) {
            isSprinting = false;
        }
    });

    // 窗口自适应
    window.addEventListener('resize', function() {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });
}

// 创建子弹
function createBullet() {
    const bullet = new THREE.Mesh(
        new THREE.SphereGeometry(0.05, 8, 8),
        new THREE.MeshBasicMaterial({color: 0xFFFF00}) // 黄色子弹
    );
    
    // 计算射击方向
    const direction = new THREE.Vector3(
        Math.sin(mouseX) * Math.cos(mouseY),
        -Math.sin(mouseY),
        Math.cos(mouseX) * Math.cos(mouseY)
    ).normalize();
    
    // 从枪口位置发射
    const gunPosition = new THREE.Vector3(0.2, -0.1, 1.0);
    const worldGunPosition = gunPosition.applyMatrix4(camera.matrixWorld);
    
    bullet.position.copy(worldGunPosition);
    bullet.position.add(direction.multiplyScalar(0.5));
    
    scene.add(bullet);
    
    bullets.push({
        mesh: bullet,
        direction: direction,
        life: bulletLife
    });
}

// 更新子弹
function updateBullets() {
    bullets = bullets.filter(bullet => {
        // 更新位置
        bullet.mesh.position.add(bullet.direction.multiplyScalar(bulletSpeed));
        
        // 减少生命值
        bullet.life -= 0.016; // 基于60fps
        
        // 检查是否击中敌人
        enemies.forEach(enemy => {
            // 使用Raycaster进行精确碰撞检测
            const ray = new THREE.Raycaster();
            ray.set(
                bullet.mesh.position.clone(),
                bullet.direction.clone()
            );
            
            // 获取敌人所有子物体
            const enemyObjects = [];
            enemy.mesh.traverse(child => {
                if (child instanceof THREE.Mesh) {
                    enemyObjects.push(child);
                }
            });
            
            const hits = ray.intersectObjects(enemyObjects);
            if (hits.length > 0) {
                enemy.health--;
                
                // 敌人受伤效果 - 遍历敌人组中的所有子物体修改材质颜色
                enemy.mesh.traverse((child) => {
                    if (child instanceof THREE.Mesh && child.material) {
                        const originalColor = child.material.color.getHex();
                        child.material.color.set(0xFF0000);
                        setTimeout(() => {
                            child.material.color.set(originalColor);
                        }, 250);
                    }
                });
                
                // 敌人死亡
                if(enemy.health <= 0) {
                    // 敌人死亡效果 - 让敌人躺下
                    enemy.mesh.rotation.x = Math.PI / 2; // 绕X轴旋转90度，使敌人躺下
                    enemy.mesh.position.y = -0.6; // 调整位置使其接触地面
                    
                    // 禁用敌人的移动和攻击
                    enemy.speed = 0;
                    enemy.attackCooldown = Infinity;
                    
                    // 移除血量条 - 确保正确清理DOM元素
                    if (enemy.healthBar && enemy.healthBar.parentNode) {
                        enemy.healthBar.parentNode.removeChild(enemy.healthBar);
                        enemy.healthBar = null;
                    }
                    
                    // 一段时间后移除敌人
                    setTimeout(() => {
                        scene.remove(enemy.mesh);
                        const enemyIndex = enemies.indexOf(enemy);
                        if (enemyIndex > -1) {
                            enemies.splice(enemyIndex, 1);
                        }
                    }, 2000); // 2秒后移除
                    
                    score +=50;
                    document.getElementById('score').innerText = '得分：'+score;
                } else {
                    score +=5;
                    document.getElementById('score').innerText = '得分：'+score;
                }
                
                // 移除子弹
                bullet.life = 0;
            }
        });
        
        // 检查是否击中障碍物 - 使用AABB精确碰撞检测
        obstacles.forEach(obstacle => {
            const obstaclePos = obstacle.mesh.position;
            const obstacleHalfSize = obstacle.size / 2;
            const bulletRadius = 0.05;
            
            // 计算子弹包围盒
            const bulletMinX = bullet.mesh.position.x - bulletRadius;
            const bulletMaxX = bullet.mesh.position.x + bulletRadius;
            const bulletMinY = bullet.mesh.position.y - bulletRadius;
            const bulletMaxY = bullet.mesh.position.y + bulletRadius;
            const bulletMinZ = bullet.mesh.position.z - bulletRadius;
            const bulletMaxZ = bullet.mesh.position.z + bulletRadius;
            
            // 计算障碍物包围盒
            const obstacleMinX = obstaclePos.x - obstacleHalfSize;
            const obstacleMaxX = obstaclePos.x + obstacleHalfSize;
            const obstacleMinY = obstaclePos.y - obstacleHalfSize;
            const obstacleMaxY = obstaclePos.y + obstacleHalfSize;
            const obstacleMinZ = obstaclePos.z - obstacleHalfSize;
            const obstacleMaxZ = obstaclePos.z + obstacleHalfSize;
            
            // AABB碰撞检测
            if (bulletMinX < obstacleMaxX && bulletMaxX > obstacleMinX &&
                bulletMinY < obstacleMaxY && bulletMaxY > obstacleMinY &&
                bulletMinZ < obstacleMaxZ && bulletMaxZ > obstacleMinZ) {
                // 移除子弹
                bullet.life = 0;
            }
        });
        
        // 如果子弹生命结束，从场景中移除
        if (bullet.life <= 0) {
            scene.remove(bullet.mesh);
            return false;
        }
        
        return true;
    });
}

// 射击逻辑 击中变黄加分
function shoot() {
    // 创建子弹
    createBullet();
    
    // 播放射击音效
    playShootSound();
    
    let ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(0,0), camera);
    
    // 检查是否击中靶子
    let targetHits = ray.intersectObjects(targets.map(t=>t.mesh));
    if(targetHits[0]) {
        let tar = targets.find(t=>t.mesh === targetHits[0].object);
        tar.mesh.material.color.set(0xFFFF00);
        setTimeout(()=>tar.mesh.material.color.set(tar.color), 250);
        score +=10;
        document.getElementById('score').innerText = '得分：'+score;
        
        // 播放击中音效
        playHitSound();
    }
}

// AABB碰撞检测函数 - 使用轴对齐包围盒进行精确碰撞检测
function checkCollision(newPos) {
    const playerRadius = 0.5;
    const playerHeight = isCrouching ? crouchingHeight : standingHeight;
    
    for (let obstacle of obstacles) {
        const obstaclePos = obstacle.mesh.position;
        const obstacleHalfSize = obstacle.size / 2;
        
        // 计算玩家包围盒
        const playerMinX = newPos.x - playerRadius;
        const playerMaxX = newPos.x + playerRadius;
        const playerMinZ = newPos.z - playerRadius;
        const playerMaxZ = newPos.z + playerRadius;
        const playerMinY = newPos.y - playerHeight;
        const playerMaxY = newPos.y;
        
        // 计算障碍物包围盒
        const obstacleMinX = obstaclePos.x - obstacleHalfSize;
        const obstacleMaxX = obstaclePos.x + obstacleHalfSize;
        const obstacleMinZ = obstaclePos.z - obstacleHalfSize;
        const obstacleMaxZ = obstaclePos.z + obstacleHalfSize;
        const obstacleMinY = obstaclePos.y - obstacleHalfSize;
        const obstacleMaxY = obstaclePos.y + obstacleHalfSize;
        
        // AABB碰撞检测 - 检查X、Y、Z三个轴是否重叠
        if (playerMinX < obstacleMaxX && playerMaxX > obstacleMinX &&
            playerMinY < obstacleMaxY && playerMaxY > obstacleMinY &&
            playerMinZ < obstacleMaxZ && playerMaxZ > obstacleMinZ) {
            return true; // 发生碰撞
        }
    }
    
    return false; // 没有碰撞
}

// 获取地面高度（包括障碍物）- 确保玩家站在障碍物顶部
function getGroundHeight(x, z) {
    let maxHeight = 0; // 地面高度
    
    // 检查所有障碍物
    obstacles.forEach(obstacle => {
        const obstaclePos = obstacle.mesh.position;
        const obstacleHalfSize = obstacle.size / 2;
        const obstacleTop = obstaclePos.y + obstacleHalfSize;
        
        // 检查玩家是否在障碍物的水平范围内（考虑玩家半径）
        const playerRadius = 0.5;
        const minX = obstaclePos.x - obstacleHalfSize - playerRadius;
        const maxX = obstaclePos.x + obstacleHalfSize + playerRadius;
        const minZ = obstaclePos.z - obstacleHalfSize - playerRadius;
        const maxZ = obstaclePos.z + obstacleHalfSize + playerRadius;
        
        // 如果玩家在障碍物范围内，返回障碍物顶部高度
        if (x >= minX && x <= maxX && z >= minZ && z <= maxZ) {
            if (obstacleTop > maxHeight) {
                maxHeight = obstacleTop;
            }
        }
    });
    
    return maxHeight;
}

// 人物移动逻辑
function movePlayer() {
    // 确定移动速度（疾跑或正常）
    let speed = isSprinting ? sprintSpeed : normalSpeed;
    let dirX = Math.sin(mouseX) * speed;
    let dirZ = Math.cos(mouseX) * speed;
    
    // 保存当前位置用于碰撞检测
    const currentPos = camera.position.clone();
    
    // 计算新位置
    let newPos = currentPos.clone();
    if(keys.w) {newPos.x += dirX; newPos.z += dirZ;}
    if(keys.s) {newPos.x -= dirX; newPos.z -= dirZ;}
    if(keys.a) {newPos.x += dirZ; newPos.z -= dirX;}
    if(keys.d) {newPos.x -= dirZ; newPos.z += dirX;}
    
    // 检查碰撞
    if (!checkCollision(newPos)) {
        // 如果没有碰撞，更新位置
        camera.position.copy(newPos);
    }
    
    // 下蹲逻辑 - 允许在下蹲时跳跃
    if (keys.c) {
        isCrouching = true;
        // 如果不在跳跃中，使用下蹲高度
        if (!isJumping) {
            camera.position.y = crouchingHeight;
        }
    } else {
        isCrouching = false;
        // 如果不在跳跃中，使用站立高度
        if (!isJumping) {
            camera.position.y = standingHeight;
        }
    }
    
    // 改进的跳跃物理 - 允许下蹲时跳跃
    if (keys[' '] && !isJumping) {
        isJumping = true;
        jumpVelocity = jumpPower;
        // 跳跃时取消下蹲状态
        isCrouching = false;
    }
    
    if (isJumping) {
        camera.position.y += jumpVelocity;
        jumpVelocity -= gravity;
        
        // 检查是否落在障碍物上
        const groundHeight = getGroundHeight(camera.position.x, camera.position.z);
        const targetHeight = isCrouching ? crouchingHeight : standingHeight;
        
        // 如果玩家高度低于或等于地面高度，落地
        if (camera.position.y <= groundHeight + targetHeight) {
            isJumping = false;
            jumpVelocity = 0;
            camera.position.y = groundHeight + targetHeight;
        }
    } else {
        // 确保相机保持在正确高度
        const groundHeight = getGroundHeight(camera.position.x, camera.position.z);
        const targetHeight = isCrouching ? crouchingHeight : standingHeight;
        const expectedY = groundHeight + targetHeight;
        
        // 如果相机高度不正确，平滑调整
        if (Math.abs(camera.position.y - expectedY) > 0.01) {
            camera.position.y = expectedY;
        }
    }
}

// 检查游戏是否结束
function checkGameOver() {
    if (playerHealth <= 0 && isGameRunning) {
        isGameRunning = false;
        showGameOverScreen();
    }
}

// 开始游戏
function startGame() {
    const startScreen = document.getElementById('start-screen');
    if (startScreen) {
        startScreen.style.display = 'none';
    }
    isGameRunning = true;
    // 捕获鼠标
    renderer.domElement.requestPointerLock();
}

// 暂停游戏
function pauseGame() {
    isPaused = true;
    const pauseScreen = document.getElementById('pause-screen');
    if (pauseScreen) {
        pauseScreen.style.display = 'flex';
    }
    // 释放鼠标锁定
    document.exitPointerLock();
}

// 继续游戏
function resumeGame() {
    isPaused = false;
    const pauseScreen = document.getElementById('pause-screen');
    if (pauseScreen) {
        pauseScreen.style.display = 'none';
    }
    // 重新捕获鼠标
    renderer.domElement.requestPointerLock();
}

// 显示游戏结束界面
function showGameOverScreen() {
    const gameOverScreen = document.getElementById('game-over-screen');
    const finalScoreElement = document.getElementById('final-score');
    if (gameOverScreen && finalScoreElement) {
        finalScoreElement.innerText = score;
        gameOverScreen.style.display = 'flex';
    }
}

// 重新开始游戏
function restartGame() {
    // 重置玩家状态
    playerHealth = maxPlayerHealth;
    updatePlayerHealth();
    score = 0;
    document.getElementById('score').innerText = '得分：' + score;
    
    // 重置相机位置
    camera.position.set(0, 2, 6);
    camera.lookAt(0, 0, 0);
    mouseX = 0;
    mouseY = 0;
    
    // 清除所有敌人
    enemies.forEach(enemy => {
        if (enemy.healthBar) {
            enemy.healthBar.remove();
        }
        scene.remove(enemy.mesh);
    });
    enemies = [];
    
    // 清除所有子弹
    bullets.forEach(bullet => scene.remove(bullet.mesh));
    bullets = [];
    enemyBullets.forEach(bullet => scene.remove(bullet.mesh));
    enemyBullets = [];
    
    // 重新创建敌人
    createEnemies();
    
    // 隐藏游戏结束界面
    const gameOverScreen = document.getElementById('game-over-screen');
    if (gameOverScreen) {
        gameOverScreen.style.display = 'none';
    }
    
    // 恢复游戏运行
    isGameRunning = true;
}

// 动画循环 画面持续渲染 不黑屏
function animate() {
    requestAnimationFrame(animate);
    
    // 检查游戏是否结束
    checkGameOver();
    
    // 只有在游戏运行时才更新游戏逻辑
    if (isGameRunning) {
        movePlayer();
        updateEnemies(); // 更新敌人位置
        updateBullets(); // 更新玩家子弹
        updateEnemyBullets(); // 更新敌人子弹
        updatePlayerHealth(); // 更新玩家血量显示
    }
    
    // 更新视角 始终生效
    camera.lookAt(
        camera.position.x + Math.sin(mouseX)*Math.cos(mouseY),
        camera.position.y - Math.sin(mouseY),
        camera.position.z + Math.cos(mouseX)*Math.cos(mouseY)
    );
    renderer.render(scene, camera);
}

// 页面加载完成后初始化游戏
window.onload = init;

// 绑定所有按钮事件
document.addEventListener('DOMContentLoaded', function() {
    // 开始按钮
    const startBtn = document.getElementById('start-btn');
    if (startBtn) {
        startBtn.addEventListener('click', startGame);
    }
    
    // 继续按钮
    const resumeBtn = document.getElementById('resume-btn');
    if (resumeBtn) {
        resumeBtn.addEventListener('click', resumeGame);
    }
    
    // 退出按钮
    const quitBtn = document.getElementById('quit-btn');
    if (quitBtn) {
        quitBtn.addEventListener('click', function() {
            // 返回开始界面
            const pauseScreen = document.getElementById('pause-screen');
            const startScreen = document.getElementById('start-screen');
            if (pauseScreen) {
                pauseScreen.style.display = 'none';
            }
            if (startScreen) {
                startScreen.style.display = 'flex';
            }
            isPaused = false;
            isGameRunning = false;
            // 重置游戏状态
            playerHealth = maxPlayerHealth;
            updatePlayerHealth();
            score = 0;
            document.getElementById('score').innerText = '得分：' + score;
        });
    }
    
    // 重新开始按钮
    const restartBtn = document.getElementById('restart-btn');
    if (restartBtn) {
        restartBtn.addEventListener('click', restartGame);
    }
});
