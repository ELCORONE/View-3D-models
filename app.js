$(document).ready(function() {
    // Инициализация сцены
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x111122);
    
    // Камера
    const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(7, 7, 10);
    
    // Рендерер
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(window.devicePixelRatio);
    document.body.appendChild(renderer.domElement);
    
    // Освещение
    const ambientLight = new THREE.AmbientLight(0x404060);
    scene.add(ambientLight);
    
    const dirLight = new THREE.DirectionalLight(0xffffff, 1);
    dirLight.position.set(1, 2, 1);
    dirLight.castShadow = true;
    scene.add(dirLight);
    
    const backLight = new THREE.DirectionalLight(0x446688, 0.5);
    backLight.position.set(-1, 0, -1);
    scene.add(backLight);
    
    const fillLight = new THREE.DirectionalLight(0x88aacc, 0.3);
    fillLight.position.set(0, 1, 1);
    scene.add(fillLight);
    
    // Вспомогательные элементы
    const gridHelper = new THREE.GridHelper(20, 20, 0x888888, 0x444444);
    scene.add(gridHelper);
    
    const axesHelper = new THREE.AxesHelper(5);
    scene.add(axesHelper);
    
    // Контроллер камеры
    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.screenSpacePanning = true;
    controls.maxPolarAngle = Math.PI;
    controls.minDistance = 1;
    controls.maxDistance = 100;
    controls.target.set(0, 0, 0);
    
    // Переменные для хранения текущей модели
    let currentModel = null;
    let modelSize = { x: 0, y: 0, z: 0 };
    let modelInfo = {
        volume: 0,
        area: 0,
        triangles: 0,
        vertices: 0
    };
    
    // Переменные для режима измерения
    let measurementMode = false;
    let measurementPoints = [];
    let measurementLine = null;
    let measurementSpheres = [];
    
    // Переменные для каркасного режима
    let wireframeMode = false;
    
    // Загрузка демо-модели
    createDemoModel();
    
    // Создание демо-модели
    function createDemoModel() {
        const geometry = new THREE.BoxGeometry(2, 1, 3);
        const material = new THREE.MeshStandardMaterial({ 
            color: 0xffaa00,
            roughness: 0.3,
            metalness: 0.1,
            side: THREE.DoubleSide
        });
        
        const mesh = new THREE.Mesh(geometry, material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        
        // Центрируем и ставим на плоскость
        normalizeModel(mesh);
        
        scene.add(mesh);
        currentModel = mesh;
        
        updateModelInfoFromGeometry(geometry);
    }
    
    // Функция нормализации модели (центрирование и установка на плоскость)
    function normalizeModel(mesh) {
        const geometry = mesh.geometry;
        
        // Вычисляем bounding box
        geometry.computeBoundingBox();
        const box = geometry.boundingBox;
        
        // Получаем центр модели
        const center = new THREE.Vector3();
        box.getCenter(center);
        
        // Находим самую нижнюю точку модели
        let minY = Infinity;
        const positionAttribute = geometry.attributes.position;
        
        for (let i = 0; i < positionAttribute.count; i++) {
            let y = positionAttribute.getY(i);
            if (y < minY) {
                minY = y;
            }
        }
        
        // Применяем трансформации к вершинам
        for (let i = 0; i < positionAttribute.count; i++) {
            let x = positionAttribute.getX(i);
            let y = positionAttribute.getY(i);
            let z = positionAttribute.getZ(i);
            
            // Центрируем по X и Z
            x -= center.x;
            z -= center.z;
            
            // Поднимаем так, чтобы нижняя точка была на Y=0
            y -= minY;
            
            positionAttribute.setXYZ(i, x, y, z);
        }
        
        positionAttribute.needsUpdate = true;
        
        // Обновляем bounding box
        geometry.computeBoundingBox();
        geometry.computeBoundingSphere();
        
        // Применяем нужный поворот (4.71 радиан = 270 градусов)
        mesh.rotation.set((Math.PI/2)*3, 0, 0);
        
        // ПОСЛЕ поворота нужно снова перецентрировать модель относительно сетки
        // Создаем bounding box с учетом поворота
        const rotatedBox = new THREE.Box3().setFromObject(mesh);
        const rotatedCenter = new THREE.Vector3();
        rotatedBox.getCenter(rotatedCenter);
        
        // Находим нижнюю точку после поворота
        let rotatedMinY = Infinity;
        // Создаем временный вектор для проверки точек после поворота
        const tempVec = new THREE.Vector3();
        const matrix = new THREE.Matrix4().makeRotationFromEuler(mesh.rotation);
        
        for (let i = 0; i < positionAttribute.count; i++) {
            let x = positionAttribute.getX(i);
            let y = positionAttribute.getY(i);
            let z = positionAttribute.getZ(i);
            
            // Применяем поворот к точке
            tempVec.set(x, y, z).applyMatrix4(matrix);
            
            if (tempVec.y < rotatedMinY) {
                rotatedMinY = tempVec.y;
            }
        }
        
        // Теперь нам нужно сдвинуть вершины так, чтобы после поворота модель стояла на Y=0
        // и была центрирована по X и Z
        
        // Для этого мы создаем новую геометрию с правильным расположением
        const newPositions = [];
        
        for (let i = 0; i < positionAttribute.count; i++) {
            let x = positionAttribute.getX(i);
            let y = positionAttribute.getY(i);
            let z = positionAttribute.getZ(i);
            
            // Применяем поворот
            tempVec.set(x, y, z).applyMatrix4(matrix);
            
            // Центрируем по X и Z относительно центра повернутой модели
            tempVec.x -= rotatedCenter.x;
            tempVec.z -= rotatedCenter.z;
            
            // Поднимаем так, чтобы нижняя точка была на Y=0
            tempVec.y -= rotatedMinY;
            
            newPositions.push(tempVec.x, tempVec.y, tempVec.z);
        }
        
        // Создаем новую геометрию с правильными позициями
        const newGeometry = new THREE.BufferGeometry();
        newGeometry.setAttribute('position', new THREE.Float32BufferAttribute(newPositions, 3));
        
        // Копируем индексы если они есть
        if (geometry.index) {
            newGeometry.setIndex(Array.from(geometry.index.array));
        }
        
        // Вычисляем нормалы для правильного освещения
        newGeometry.computeVertexNormals();
        
        // Обновляем геометрию модели
        mesh.geometry = newGeometry;
        
        // Сбрасываем поворот и позицию
        mesh.rotation.set(0, 0, 0);
        mesh.position.set(0, 0, 0);
        
        // Получаем размер для масштабирования
        newGeometry.computeBoundingBox();
        const finalBox = newGeometry.boundingBox;
        const size = new THREE.Vector3();
        finalBox.getSize(size);
        
        const maxDim = Math.max(size.x, size.y, size.z);
        
        // Масштабируем для удобного просмотра
        const targetSize = 10;
        
        if (maxDim > targetSize) {
            const scale = targetSize / maxDim;
            mesh.scale.set(scale, scale, scale);
        } else if (maxDim < targetSize * 0.5) {
            const scale = targetSize / maxDim * 0.5;
            mesh.scale.set(scale, scale, scale);
        }
    }
    
    // Обработчик выбора файла
    $('#stl-file').on('change', function(e) {
        const file = e.target.files[0];
        if (!file) return;
        
        $('#file-name').text(file.name);
        
        const reader = new FileReader();
        reader.onload = function(event) {
            const arrayBuffer = event.target.result;
            loadSTLFromBuffer(arrayBuffer);
        };
        reader.readAsArrayBuffer(file);
    });
    
    // Загрузка STL из буфера
    function loadSTLFromBuffer(buffer) {
        const loader = new THREE.STLLoader();
        
        try {
            const geometry = loader.parse(buffer);
            
            // Удаление текущей модели
            if (currentModel) {
                scene.remove(currentModel);
            }
            
            // Очистка измерений
            clearMeasurements();
            
            // Создание материала
            const material = new THREE.MeshStandardMaterial({
                color: $('#color-picker').val(),
                roughness: 0.3,
                metalness: 0.1,
                side: THREE.DoubleSide,
                wireframe: wireframeMode
            });
            
            const mesh = new THREE.Mesh(geometry, material);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            
            // Центрирование и правильная установка на плоскость
            normalizeModel(mesh);
            
            scene.add(mesh);
            currentModel = mesh;
            
            // Обновление информации
            updateModelInfoFromGeometry(geometry);
            
            // Сброс камеры для лучшего обзора
            setTimeout(() => {
                fitCameraToObject(camera, controls, mesh, 1.2);
            }, 100);
            
        } catch (error) {
            console.error('Ошибка загрузки STL:', error);
            alert('Ошибка при загрузке STL файла. Убедитесь, что файл корректен.');
        }
    }
    
    // Функции для поворота модели
    function rotateModelX(angle) {
        if (!currentModel) return;
        
        // Поворачиваем модель
        currentModel.rotation.x += angle;
        
        // После поворота нужно пересчитать позицию на сетке
        snapModelToGround(currentModel);
        
        // Обновляем информацию о размерах
        updateModelInfoFromGeometry(currentModel.geometry);
    }
    
    function rotateModelY(angle) {
        if (!currentModel) return;
        currentModel.rotation.y += angle;
        // Поворот вокруг Y не влияет на положение по высоте
        updateModelInfoFromGeometry(currentModel.geometry);
    }
    
    function rotateModelZ(angle) {
        if (!currentModel) return;
        
        // Поворачиваем модель
        currentModel.rotation.z += angle;
        
        // После поворота нужно пересчитать позицию на сетке
        snapModelToGround(currentModel);
        
        // Обновляем информацию о размерах
        updateModelInfoFromGeometry(currentModel.geometry);
    }
    
    // Функция для установки модели на плоскость после поворота
    function snapModelToGround(mesh) {
        if (!mesh) return;
        
        // Создаем bounding box с учетом текущего поворота
        const box = new THREE.Box3().setFromObject(mesh);
        
        // Находим нижнюю точку
        const minY = box.min.y;
        
        // Смещаем модель так, чтобы нижняя точка была на Y=0
        mesh.position.y -= minY;
    }
    
    // Функция для автоматической подгонки камеры под объект
    function fitCameraToObject(camera, controls, object, offset = 1.2) {
        const box = new THREE.Box3().setFromObject(object);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        
        const maxSize = Math.max(size.x, size.y, size.z);
        const fitHeightDistance = maxSize / (2 * Math.atan(Math.PI * camera.fov / 360));
        const fitWidthDistance = fitHeightDistance / camera.aspect;
        const distance = offset * Math.max(fitHeightDistance, fitWidthDistance);
        
        const direction = new THREE.Vector3(1, 1, 1).normalize();
        const newPosition = direction.multiplyScalar(distance).add(center);
        
        camera.position.copy(newPosition);
        controls.target.copy(center);
        controls.update();
    }
    
    // Обновление информации о модели
    function updateModelInfoFromGeometry(geometry) {
        if (!currentModel) return;
        
        // Создаем bounding box с учетом всех трансформаций
        const box = new THREE.Box3().setFromObject(currentModel);
        
        // Получаем размеры в мировых координатах
        const size = new THREE.Vector3();
        box.getSize(size);
        
        // Получаем масштаб модели
        const scale = currentModel.scale.x;
        
        // Размеры в мм (делим на масштаб, чтобы получить оригинальный размер)
        modelSize = {
            x: size.x / scale,
            y: size.y / scale,
            z: size.z / scale
        };
        
        // Подсчет треугольников и вершин
        if (geometry.index) {
            modelInfo.triangles = geometry.index.count / 3;
        } else {
            modelInfo.triangles = geometry.attributes.position.count / 3;
        }
        
        modelInfo.vertices = geometry.attributes.position.count;
        
        // Объем (упрощенный расчет через bounding box)
        modelInfo.volume = modelSize.x * modelSize.y * modelSize.z;
        
        // Площадь поверхности (упрощенная)
        modelInfo.area = 2 * (modelSize.x * modelSize.y + modelSize.x * modelSize.z + modelSize.y * modelSize.z);
        
        updateModelInfo();
    }
    
    // Обновление отображения информации
    function updateModelInfo() {
        $('#size-x').text(modelSize.x.toFixed(2) + ' мм');
        $('#size-y').text(modelSize.y.toFixed(2) + ' мм');
        $('#size-z').text(modelSize.z.toFixed(2) + ' мм');
        $('#volume').text(modelInfo.volume.toFixed(2) + ' мм³');
        $('#area').text(modelInfo.area.toFixed(2) + ' мм²');
        $('#triangles').text(modelInfo.triangles);
        $('#vertices').text(modelInfo.vertices);
    }
    
    // Сброс камеры
    function resetCamera() {
        if (currentModel) {
            fitCameraToObject(camera, controls, currentModel, 1.2);
        } else {
            controls.target.set(0, 0, 0);
            camera.position.set(5, 5, 10);
            controls.update();
        }
    }
    
    // Изменение цвета
    $('#color-picker').on('input', function() {
        if (currentModel) {
            currentModel.material.color.set($(this).val());
        }
    });
    
    // Создание скриншота
    $('#screenshot').click(function() {
        const gridVisible = gridHelper.visible;
        const axesVisible = axesHelper.visible;
        
        gridHelper.visible = false;
        axesHelper.visible = false;
        
        renderer.render(scene, camera);
        
        const canvas = renderer.domElement;
        const image = canvas.toDataURL('image/png');
        
        gridHelper.visible = gridVisible;
        axesHelper.visible = axesVisible;
        
        const link = document.createElement('a');
        link.download = 'screenshot.png';
        link.href = image;
        link.click();
    });
    
    // Сброс камеры
    $('#reset-camera').click(resetCamera);
    
    // Каркасный режим
    $('#wireframe-toggle').click(function() {
        wireframeMode = !wireframeMode;
        if (currentModel) {
            currentModel.material.wireframe = wireframeMode;
        }
        $(this).text(wireframeMode ? '🔳 Обычный' : '🔲 Каркас');
    });
    
    // Режим линейки
    $('#measurement-mode').click(function() {
        measurementMode = !measurementMode;
        $(this).toggleClass('active');
        
        if (!measurementMode) {
            clearMeasurements();
        }
        
        $('#measurement-info').css('display', measurementMode ? 'block' : 'none');
    });
    
    // Кнопки поворота
    $('#rotate-x').click(function() {
        rotateModelX(Math.PI / 2);
    });
    
    $('#rotate-y').click(function() {
        rotateModelY(Math.PI / 2);
    });
    
    $('#rotate-z').click(function() {
        rotateModelZ(Math.PI / 2);
    });
    
    $('#reset-rotation').click(function() {
        if (currentModel) {
            // Сохраняем масштаб
            const currentScale = currentModel.scale.clone();
            
            // Пересоздаем модель с нуля для правильного сброса
            const geometry = currentModel.geometry.clone();
            const material = currentModel.material.clone();
            
            scene.remove(currentModel);
            
            const newMesh = new THREE.Mesh(geometry, material);
            newMesh.castShadow = true;
            newMesh.receiveShadow = true;
            
            // Применяем нормализацию
            normalizeModel(newMesh);
            
            // Восстанавливаем масштаб
            newMesh.scale.copy(currentScale);
            
            scene.add(newMesh);
            currentModel = newMesh;
            
            updateModelInfoFromGeometry(geometry);
            resetCamera();
        }
    });
    
    // НОВАЯ ФУНКЦИЯ: Создание GIF анимации
 function createGifAnimation() {
    if (!currentModel) {
        alert('Сначала загрузите модель');
        return;
    }
    
    // Показываем индикатор прогресса
    $('#measurement-info').css('display', 'block');
    $('#measurement-info h4').text('Создание GIF... 0%');
    $('#distance').parent().hide();
    
    // Сохраняем исходное состояние
    const originalRotation = currentModel.rotation.clone();
    const originalCameraPos = camera.position.clone();
    const originalTarget = controls.target.clone();
    const originalGridVisible = gridHelper.visible;
    const originalAxesVisible = axesHelper.visible;
    
    // Временно скрываем вспомогательные элементы
    gridHelper.visible = false;
    axesHelper.visible = false;
    
    // Подгоняем камеру для лучшего обзора
    fitCameraToObject(camera, controls, currentModel, 1.5);
    
    // Параметры GIF
    const totalFrames = 36; // 36 кадров
    const gifWidth = 800;
    const gifHeight = 600;
    
    // Создаем временный canvas для захвата кадров
    const captureCanvas = document.createElement('canvas');
    captureCanvas.width = gifWidth;
    captureCanvas.height = gifHeight;
    const captureContext = captureCanvas.getContext('2d');
    
    // Массив для хранения кадров
    const frames = [];
    
    // Функция для захвата кадра
    function captureFrame(rotationY) {
        return new Promise((resolve) => {
            // Устанавливаем поворот
            currentModel.rotation.y = rotationY;
            
            // Обновляем контроллер
            controls.update();
            
            // Рендерим сцену
            renderer.render(scene, camera);
            
            // Копируем содержимое WebGL canvas на наш canvas
            captureContext.drawImage(renderer.domElement, 0, 0, gifWidth, gifHeight);
            
            // Получаем данные изображения
            const imageData = captureCanvas.toDataURL('image/png');
            
            // Небольшая задержка для стабильности
            setTimeout(() => {
                resolve(imageData);
            }, 50);
        });
    }
    
    // Асинхронная функция для создания GIF
    async function generateGif() {
        try {
            // Создаем GIF
            const gif = new GIF({
                workers: 4,
                quality: 10,
                width: gifWidth,
                height: gifHeight,
                workerScript: 'gif.worker.js',
                dither: false,
                transparent: null
            });
            
            // Захватываем кадры последовательно
            for (let i = 0; i < totalFrames; i++) {
                const rotationY = (i / totalFrames) * Math.PI * 2;
                
                // Обновляем прогресс
                const progress = Math.round((i + 1) / totalFrames * 100);
                $('#measurement-info h4').text(`Создание GIF... ${progress}%`);
                
                // Захватываем кадр
                const imageData = await captureFrame(rotationY);
                
                // Создаем Image элемент из data URL
                const img = new Image();
                await new Promise((resolve) => {
                    img.onload = resolve;
                    img.src = imageData;
                });
                
                // Добавляем кадр в GIF
                gif.addFrame(img, { 
                    delay: 250, // 250ms * 36 = 9 секунд
                    copy: true
                });
            }
            
            // Восстанавливаем исходное состояние
            currentModel.rotation.copy(originalRotation);
            camera.position.copy(originalCameraPos);
            controls.target.copy(originalTarget);
            controls.update();
            
            gridHelper.visible = originalGridVisible;
            axesHelper.visible = originalAxesVisible;
            
            // Рендерим GIF
            gif.on('finished', function(blob) {
                // Скачиваем
                const link = document.createElement('a');
                link.download = 'model-rotation.gif';
                link.href = URL.createObjectURL(blob);
                link.click();
                
                // Восстанавливаем интерфейс
                $('#measurement-info').css('display', 'none');
                $('#measurement-info h4').text('Режим измерения');
                $('#distance').parent().show();
                
                // Очищаем память
                URL.revokeObjectURL(link.href);
            });
            
            gif.on('progress', function(p) {
                const totalProgress = 100 + Math.round(p * 100);
                $('#measurement-info h4').text(`Создание GIF... Рендеринг ${Math.round(p * 100)}%`);
            });
            
            gif.render();
            
        } catch (error) {
            console.error('Ошибка создания GIF:', error);
            alert('Ошибка при создании GIF: ' + error.message);
            
            // Восстанавливаем интерфейс и состояние
            currentModel.rotation.copy(originalRotation);
            camera.position.copy(originalCameraPos);
            controls.target.copy(originalTarget);
            controls.update();
            
            gridHelper.visible = originalGridVisible;
            axesHelper.visible = originalAxesVisible;
            
            $('#measurement-info').css('display', 'none');
            $('#measurement-info h4').text('Режим измерения');
            $('#distance').parent().show();
        }
    }
    
    // Запускаем генерацию
    generateGif();
}
    // Кнопка создания GIF
    $('#create-gif').click(createGifAnimation);
    
    // Обработка кликов для измерения
    renderer.domElement.addEventListener('click', function(event) {
        if (!measurementMode || !currentModel) return;
        
        const raycaster = new THREE.Raycaster();
        const mouse = new THREE.Vector2();
        
        mouse.x = (event.clientX / renderer.domElement.clientWidth) * 2 - 1;
        mouse.y = -(event.clientY / renderer.domElement.clientHeight) * 2 + 1;
        
        raycaster.setFromCamera(mouse, camera);
        
        const intersects = raycaster.intersectObject(currentModel);
        
        if (intersects.length > 0) {
            const point = intersects[0].point;
            
            measurementPoints.push(point.clone());
            
            const sphereGeometry = new THREE.SphereGeometry(0.1, 16, 16);
            const sphereMaterial = new THREE.MeshStandardMaterial({ color: 0xff0000, emissive: 0x330000 });
            const sphere = new THREE.Mesh(sphereGeometry, sphereMaterial);
            sphere.position.copy(point);
            scene.add(sphere);
            measurementSpheres.push(sphere);
            
            if (measurementPoints.length === 2) {
                calculateAndShowDistance();
            }
        }
    });
    
    // Вычисление и отображение расстояния
    function calculateAndShowDistance() {
        if (measurementPoints.length !== 2) return;
        
        const distance = measurementPoints[0].distanceTo(measurementPoints[1]);
        
        const points = [
            measurementPoints[0],
            measurementPoints[1]
        ];
        
        const lineGeometry = new THREE.BufferGeometry().setFromPoints(points);
        const lineMaterial = new THREE.LineBasicMaterial({ color: 0xff0000 });
        
        if (measurementLine) {
            scene.remove(measurementLine);
        }
        
        measurementLine = new THREE.Line(lineGeometry, lineMaterial);
        scene.add(measurementLine);
        
        // Учитываем масштаб при измерении
        const scale = currentModel.scale.x;
        const distanceMM = distance / scale;
        $('#distance').text(distanceMM.toFixed(2));
        
        measurementPoints = [];
    }
    
    // Очистка измерений
    function clearMeasurements() {
        measurementPoints = [];
        
        if (measurementLine) {
            scene.remove(measurementLine);
            measurementLine = null;
        }
        
        measurementSpheres.forEach(sphere => {
            scene.remove(sphere);
        });
        measurementSpheres = [];
        
        $('#distance').text('0.00');
    }
    
    // Анимация
    function animate() {
        requestAnimationFrame(animate);
        
        controls.update();
        
        renderer.render(scene, camera);
    }
    
    animate();
    
    // Обработка изменения размера окна
    window.addEventListener('resize', onWindowResize, false);
    
    function onWindowResize() {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    }
    
    // Drag & drop
    document.addEventListener('dragover', function(event) {
        event.preventDefault();
        event.stopPropagation();
        document.body.style.opacity = '0.8';
    });
    
    document.addEventListener('dragleave', function(event) {
        event.preventDefault();
        event.stopPropagation();
        document.body.style.opacity = '1';
    });
    
    document.addEventListener('drop', function(event) {
        event.preventDefault();
        event.stopPropagation();
        document.body.style.opacity = '1';
        
        const files = event.dataTransfer.files;
        if (files.length > 0) {
            const file = files[0];
            if (file.name.toLowerCase().endsWith('.stl')) {
                $('#file-name').text(file.name);
                
                const reader = new FileReader();
                reader.onload = function(event) {
                    const arrayBuffer = event.target.result;
                    loadSTLFromBuffer(arrayBuffer);
                };
                reader.readAsArrayBuffer(file);
            } else {
                alert('Пожалуйста, выберите STL файл');
            }
        }
    });
});
