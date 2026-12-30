import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';

export function initThreeModel(container: HTMLElement | null) {
    if (!container) return;

    container.innerHTML = '';

    const W = container.clientWidth || 400;
        const H = container.clientHeight || 400;

        const scene = new THREE.Scene();
        scene.background = new THREE.Color('#F6F7F8');

        const camera = new THREE.PerspectiveCamera(45, W / H, 0.1, 100);
        camera.position.set(3.5, 1.8, 3.5);

        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setSize(W, H);
        renderer.setPixelRatio(window.devicePixelRatio);
        renderer.autoClear = false;
        container.appendChild(renderer.domElement);

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.05;
        controls.target.set(0, 1.0, 0);

        controls.mouseButtons = {
            LEFT: THREE.MOUSE.ROTATE,
            MIDDLE: THREE.MOUSE.PAN,
            RIGHT: THREE.MOUSE.PAN
        };

        scene.add(new THREE.AmbientLight(0xffffff, 1.2));
        const d1 = new THREE.DirectionalLight(0xffffff, 0.8);
        d1.position.set(5, 10, 5); scene.add(d1);
        const d2 = new THREE.DirectionalLight(0xffffff, 0.5);
        d2.position.set(-5, 5, -5); scene.add(d2);

        scene.add(new THREE.GridHelper(24, 24, 0xCBD1D8, 0xE5E8EC));

        const gMat = new THREE.MeshPhongMaterial({
            color: 0x64748B, shininess: 22, flatShading: false,
            transparent: true, opacity: 0.84, emissive: 0x1E293B, emissiveIntensity: 0.06
        });
        const jMat = new THREE.MeshPhongMaterial({
            color: 0x475569, shininess: 28, flatShading: false,
            transparent: true, opacity: 0.92, emissive: 0x0F172A, emissiveIntensity: 0.05
        });

        function mkBall(r) { return new THREE.IcosahedronGeometry(r, 2); }
        function mkCyl(r1, r2, h) { return new THREE.CylinderGeometry(r1, r2, h, 16); }

        const bones: any = {};

        bones.root = new THREE.Group();
        scene.add(bones.root);

        const getBoneMat = () => new THREE.MeshPhongMaterial({
            color: 0x64748B, shininess: 22, flatShading: false,
            transparent: true, opacity: 0.86, emissive: 0x1E293B, emissiveIntensity: 0.06
        });

        bones.pelvis = new THREE.Group();
        bones.pelvis.position.set(0, 0.95, 0);
        bones.root.add(bones.pelvis);

        bones.matPelvis = getBoneMat();
        let m;

        m = new THREE.Mesh(mkCyl(0.16, 0.16, 0.15), bones.matPelvis); m.position.y = 0.075; bones.pelvis.add(m);
        bones.pelvis.add(new THREE.Mesh(mkBall(0.14), jMat));

        bones.spine1 = new THREE.Group(); bones.spine1.position.set(0, 0.15, 0); bones.pelvis.add(bones.spine1);
        bones.matSpine1 = getBoneMat();
        m = new THREE.Mesh(mkCyl(0.15, 0.16, 0.15), bones.matSpine1); m.position.y = 0.075; bones.spine1.add(m);
        bones.spine1.add(new THREE.Mesh(mkBall(0.13), jMat));

        bones.spine2 = new THREE.Group(); bones.spine2.position.set(0, 0.15, 0); bones.spine1.add(bones.spine2);
        bones.matSpine2 = getBoneMat();
        m = new THREE.Mesh(mkCyl(0.15, 0.15, 0.15), bones.matSpine2); m.position.y = 0.075; bones.spine2.add(m);
        bones.spine2.add(new THREE.Mesh(mkBall(0.13), jMat));

        bones.spine3 = new THREE.Group(); bones.spine3.position.set(0, 0.15, 0); bones.spine2.add(bones.spine3);
        bones.matSpine3 = getBoneMat();
        m = new THREE.Mesh(mkCyl(0.16, 0.15, 0.15), bones.matSpine3); m.position.y = 0.075; bones.spine3.add(m);
        bones.spine3.add(new THREE.Mesh(mkBall(0.14), jMat));

        bones.chest = new THREE.Group(); bones.chest.position.set(0, 0.15, 0); bones.spine3.add(bones.chest);
        bones.matChest = getBoneMat();
        m = new THREE.Mesh(mkCyl(0.17, 0.16, 0.15), bones.matChest); m.position.y = 0.075; bones.chest.add(m);
        bones.chest.add(new THREE.Mesh(mkBall(0.15), jMat));

        bones.neck = new THREE.Group(); bones.neck.position.set(0, 0.15, 0); bones.chest.add(bones.neck);

        bones.matNeck = getBoneMat();
        m = new THREE.Mesh(mkCyl(0.05, 0.06, 0.06), bones.matNeck); m.position.y = 0.03; bones.neck.add(m);
        bones.head = new THREE.Group(); bones.head.position.set(0, 0.06, 0); bones.neck.add(bones.head);

        m = new THREE.Mesh(mkBall(0.15), gMat); m.position.y = 0.12; bones.head.add(m);

        function buildArm(sign) {
            const anchor = new THREE.Group();
            anchor.position.set(sign * 0.19, 0.10, 0);
            bones.chest.add(anchor);

            const shoulderPad = new THREE.Group();
            anchor.add(shoulderPad);
            shoulderPad.add(new THREE.Mesh(mkBall(0.045), jMat));

            const upperArm = new THREE.Group();
            anchor.add(upperArm);

            const matArm = getBoneMat();
            m = new THREE.Mesh(mkCyl(0.075, 0.07, 0.28), matArm); m.position.y = -0.14; upperArm.add(m);

            const elbow = new THREE.Group(); elbow.position.set(0, -0.28, 0); upperArm.add(elbow);
            elbow.add(new THREE.Mesh(mkBall(0.07), jMat));

            const forearm = new THREE.Group(); elbow.add(forearm);

            m = new THREE.Mesh(mkCyl(0.07, 0.065, 0.26), gMat); m.position.y = -0.13; forearm.add(m);

            const hand = new THREE.Group(); hand.position.set(0, -0.26, 0); forearm.add(hand);
            hand.add(new THREE.Mesh(mkBall(0.075), jMat));

            return { anchor, shoulderPad, upperArm, elbow, forearm, hand, matArm };
        }
        const lArm = buildArm(-1);
        const rArm = buildArm(+1);

        bones.lShoulder = lArm.shoulderPad;
        bones.rShoulder = rArm.shoulderPad;

        const hips = new THREE.Group();
        hips.position.set(0, 0.95, 0);
        bones.root.add(hips);

        function buildLeg(sign) {

            const hip = new THREE.Group(); hip.position.set(sign * 0.12, 0, 0); hips.add(hip);
            hip.add(new THREE.Mesh(mkBall(0.08), jMat));

            const thigh = new THREE.Group(); hip.add(thigh);
            m = new THREE.Mesh(mkCyl(0.10, 0.09, 0.42), gMat); m.position.y = -0.21; thigh.add(m);

            const knee = new THREE.Group(); knee.position.set(0, -0.42, 0); thigh.add(knee);
            knee.add(new THREE.Mesh(mkBall(0.085), jMat));

            const shin = new THREE.Group(); knee.add(shin);
            m = new THREE.Mesh(mkCyl(0.09, 0.08, 0.47), gMat); m.position.y = -0.235; shin.add(m);

            const ankle = new THREE.Group(); ankle.position.set(0, -0.47, 0); shin.add(ankle);
            ankle.add(new THREE.Mesh(mkBall(0.075), jMat));

            const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.22), gMat);
            foot.position.set(0, -0.03, 0.05); ankle.add(foot);
        }
        buildLeg(-1); buildLeg(+1);

        lArm.anchor.rotation.z = 0.2;
        lArm.upperArm.rotation.x = -1.2;
        lArm.upperArm.rotation.z = 0.45;
        lArm.forearm.rotation.x = -0.5;
        lArm.forearm.rotation.z = -0.1;

        rArm.anchor.rotation.z = -0.2;
        rArm.upperArm.rotation.x = -1.2;
        rArm.upperArm.rotation.z = -0.45;
        rArm.forearm.rotation.x = -0.5;
        rArm.forearm.rotation.z = 0.1;

        window.mannequinBones = bones;

        const wrench = new THREE.Group();

        const wMat = new THREE.MeshPhongMaterial({ color: 0xef4444, flatShading: true, transparent: true, opacity: 0.5 });
        const wNoseMat = new THREE.MeshPhongMaterial({ color: 0xb91c1c, flatShading: true, transparent: true, opacity: 0.5 });

        window.updateWrenchState = (isOn) => {
            if (isOn) {

                wMat.color.setHex(0x22c55e);
                wNoseMat.color.setHex(0x16a34a);
            } else {

                wMat.color.setHex(0xef4444);
                wNoseMat.color.setHex(0xb91c1c);
            }
        };

        const handle = new THREE.Mesh(mkCyl(0.025, 0.02, 0.14), wMat);
        handle.position.set(0, 0, 0);
        wrench.add(handle);

        const housing = new THREE.Mesh(mkCyl(0.045, 0.05, 0.22), wMat);
        housing.rotation.x = Math.PI / 2;
        housing.position.set(0, 0.08, 0.05);
        wrench.add(housing);

        const nose = new THREE.Mesh(mkCyl(0.02, 0.035, 0.10), wNoseMat);
        nose.rotation.x = Math.PI / 2;
        nose.position.set(0, 0.08, 0.20);
        wrench.add(nose);

        wrench.position.set(0, 0.08, 0.42);
        wrench.rotation.set(0, 0, 0);
        bones.chest.add(wrench);

        const targetRotations: Record<string, { x: number; z: number }> = {
            pelvis:    { x: 0, z: 0 },
            spine1:    { x: 0, z: 0 },
            spine2:    { x: 0, z: 0 },
            chest:     { x: 0, z: 0 },
            neck:      { x: 0, z: 0 },
            lShoulder: { x: 0, z: 0 },
            rShoulder: { x: 0, z: 0 },
        };

        window.boneTargets = targetRotations;

        window.updateBoneStatus = (boneName: string, status: string) => {
            let mat;
            switch(boneName) {
                case 'pelvis': mat = bones.matPelvis; break;
                case 'spine2': mat = bones.matSpine2; break;
                case 'chest':  mat = bones.matChest; break;
                case 'neck':   mat = bones.matNeck; break;
                case 'lShoulder': mat = lArm.matArm; break;
                case 'rShoulder': mat = rArm.matArm; break;
            }
            if (mat) {
                if (status === 'Bad Pose') {
                    mat.color.setHex(0xDC2626);
                    mat.emissive.setHex(0x991B1B);
                } else if (status === 'Working Pose') {
                    mat.color.setHex(0xD97706);
                    mat.emissive.setHex(0x92400E);
                } else if (status === 'Neutral Pose') {
                    mat.color.setHex(0x059669);
                    mat.emissive.setHex(0x065F46);
                } else {
                    mat.color.setHex(0x64748B);
                    mat.emissive.setHex(0x1E293B);
                }
            }
        };

        const sensors: any = {};
        const sensorMeshes: THREE.Group[] = [];

        function addSensor(parent: THREE.Object3D, id: string, offset: THREE.Vector3, rotX = 0) {
            const grp = new THREE.Group();
            grp.position.copy(offset);
            grp.rotation.x = rotX;
            parent.add(grp);

            const boardGeo = new THREE.BoxGeometry(0.09, 0.012, 0.065);
            const boardMat = new THREE.MeshPhongMaterial({ color: 0x1e3a5f, shininess: 60 });
            const board = new THREE.Mesh(boardGeo, boardMat);
            grp.add(board);

            const chipGeo = new THREE.BoxGeometry(0.025, 0.007, 0.025);
            const chipMat = new THREE.MeshPhongMaterial({ color: 0xb8860b, shininess: 80 });
            const chip = new THREE.Mesh(chipGeo, chipMat);
            chip.position.set(0.01, 0.009, 0);
            grp.add(chip);

            const pinGeo = new THREE.SphereGeometry(0.005, 4, 4);
            const pinMat = new THREE.MeshPhongMaterial({ color: 0xffd700 });
            const pinPositions = [
                [-0.038, 0.007, -0.025], [-0.038, 0.007, -0.015],
                [-0.038, 0.007,  0.005], [-0.038, 0.007,  0.015],
                [ 0.038, 0.007, -0.015], [ 0.038, 0.007,  0.005],
            ];
            pinPositions.forEach(p => {
                const pin = new THREE.Mesh(pinGeo, pinMat);
                pin.position.set(...(p as [number,number,number]));
                grp.add(pin);
            });

            const c = document.createElement('canvas');
            c.width = 64; c.height = 64;
            const ctx = c.getContext('2d')!;
            ctx.fillStyle = '#111315';
            ctx.beginPath(); ctx.arc(32, 32, 30, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#ffffff'; ctx.font = 'bold 30px sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(id, 32, 34);
            const sp = new THREE.Sprite(new THREE.SpriteMaterial({
                map: new THREE.CanvasTexture(c),
                depthTest: false,
            }));
            sp.scale.set(0.08, 0.08, 1);

            sp.position.set(0, 0.07, 0);
            grp.add(sp);

            grp.traverse(child => {
                if (child instanceof THREE.Mesh || child instanceof THREE.Sprite) {
                    child.userData.isSensorMesh = true;
                }
            });

            sensors[id] = grp;
            sensorMeshes.push(grp);
        }

        addSensor(bones.lShoulder, 'B', new THREE.Vector3(-0.01, 0.06, 0), 0);
        addSensor(bones.rShoulder, 'C', new THREE.Vector3( 0.01, 0.06, 0), 0);

        const spineRot = -Math.PI / 2;
        addSensor(bones.neck,   'A', new THREE.Vector3(0, 0, -0.18), spineRot);
        addSensor(bones.chest,  'D', new THREE.Vector3(0, 0, -0.18), spineRot);
        addSensor(bones.spine2, 'E', new THREE.Vector3(0, 0, -0.18), spineRot);
        addSensor(bones.pelvis, 'F', new THREE.Vector3(0, 0, -0.18), spineRot);

        window.toggleSensors = (visible: boolean) => {
            sensorMeshes.forEach(g => { g.visible = visible; });
        };

        window.toggleCharacter = (visible: boolean) => {
            if (!bones.root) return;
            bones.root.traverse((child: any) => {
                if (!child.userData?.isSensorMesh && child instanceof THREE.Mesh) {
                    child.visible = visible;
                }
            });
        };

        window.setCameraView = (view: 'front' | 'side' | 'perspective') => {
            const dist = 4.0;
            if (view === 'side') {
                targetCamPos = controls.target.clone().add(new THREE.Vector3(dist, 0.2, 0));
            } else if (view === 'front') {
                targetCamPos = controls.target.clone().add(new THREE.Vector3(0, 0.2, dist));
            } else if (view === 'perspective') {
                targetCamPos = new THREE.Vector3(3.5, 1.8, 3.5);
            }
        };

        const colorGreen = new THREE.Color(0x22c55e);
        function updateSensorLines() {

        }

        const CUBE_SZ = 100;
        const CUBE_PD = 16;
        const cubeScene = new THREE.Scene();
        cubeScene.background = null;

        const cubeCamera = new THREE.OrthographicCamera(-4, 4, 4, -4, 0.1, 100);
        cubeCamera.position.set(0, 0, 5);
        cubeScene.add(new THREE.AmbientLight(0xffffff, 0.9));
        const cLight = new THREE.DirectionalLight(0xffffff, 0.5);
        cLight.position.set(3, 5, 5); cubeScene.add(cLight);

        const pS = 1.3;
        const interactivePcs: any[] = [];
        const cubeGrp = new THREE.Group();

        function makePcMat(hover: boolean) {
            const cv = document.createElement('canvas');
            cv.width = 32; cv.height = 32;
            const cx = cv.getContext('2d');
            cx.fillStyle = hover ? '#bae6fd' : '#ffffff';
            cx.fillRect(0, 0, 32, 32);
            return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv) });
        }

        function makeLabelMat(text) {
            const cv = document.createElement('canvas');
            cv.width = 512; cv.height = 512;
            const cx = cv.getContext('2d');
            cx.clearRect(0,0,512,512);
            cx.fillStyle = '#1e3a5f';
            cx.font = 'bold 122px Arial';
            cx.textAlign = 'center'; cx.textBaseline = 'middle';
            cx.fillText(text, 256, 256);
            return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false });
        }

        const labelMats = [
            makeLabelMat('RIGHT'), makeLabelMat('LEFT'),
            makeLabelMat('TOP'), makeLabelMat('BOT'),
            makeLabelMat('FRONT'), makeLabelMat('BACK')
        ];

        for (let x = -1; x <= 1; x++) {
            for (let y = -1; y <= 1; y++) {
                for (let z = -1; z <= 1; z++) {
                    if (x===0&&y===0&&z===0) continue;
                    const geo = new THREE.BoxGeometry(pS, pS, pS);
                    const mats = [];
                    for (let fi = 0; fi < 6; fi++) mats.push(makePcMat(false));
                    const mesh = new THREE.Mesh(geo, mats.slice());
                    mesh.position.set(x*pS, y*pS, z*pS);
                    mesh.userData = { direction: new THREE.Vector3(x,y,z).normalize(), defaultMats: mats };
                    cubeGrp.add(mesh);
                    interactivePcs.push(mesh);
                }
            }
        }

        const tGeo = new THREE.PlaneGeometry(pS*3, pS*3);
        const tDist = pS*1.5 + 0.05;
        const tData = [
            {m: labelMats[0], p: [tDist,0,0], r: [0, Math.PI/2, 0]},
            {m: labelMats[1], p: [-tDist,0,0], r: [0, -Math.PI/2, 0]},
            {m: labelMats[2], p: [0,tDist,0], r: [-Math.PI/2, 0, 0]},
            {m: labelMats[3], p: [0,-tDist,0], r: [Math.PI/2, 0, 0]},
            {m: labelMats[4], p: [0,0,tDist], r: [0, 0, 0]},
            {m: labelMats[5], p: [0,0,-tDist], r: [0, Math.PI, 0]}
        ];
        tData.forEach(d => {
            const mesh = new THREE.Mesh(tGeo, d.m);
            mesh.position.set(...d.p);
            mesh.rotation.set(...d.r);
            cubeGrp.add(mesh);
        });

        cubeGrp.add(new THREE.LineSegments(
            new THREE.EdgesGeometry(new THREE.BoxGeometry(pS*3, pS*3, pS*3)),
            new THREE.LineBasicMaterial({ color: 0xcbd5e1 })
        ));
        cubeScene.add(cubeGrp);

        const toggleModel = document.getElementById('toggle-model');
        if (toggleModel) {
            toggleModel.addEventListener('change', (e) => {
                const show = e.target.checked;
                bones.root.traverse(child => {

                    if ((child instanceof THREE.Mesh) && !child.userData.isLine && !child.userData.isSensorMesh) {
                        child.visible = show;
                    }
                });
            });
        }

        const ray = new THREE.Raycaster();
        const mpos = new THREE.Vector2();
        let targetCamPos = null;
        let hovPiece = null;

        container.addEventListener('pointermove', (e) => {
            const rect = container.getBoundingClientRect();
            const px = e.clientX - rect.left;
            const py = e.clientY - rect.top;
            const cw = container.clientWidth;
            const vL = cw - CUBE_SZ - CUBE_PD;
            const vR = cw - CUBE_PD;
            const vT = CUBE_PD;
            const vB = CUBE_PD + CUBE_SZ;

            if (hovPiece) { hovPiece.material = hovPiece.userData.defaultMats; hovPiece = null; container.style.cursor = ''; }

            if (px >= vL && px <= vR && py >= vT && py <= vB) {
                mpos.x = ((px - vL) / CUBE_SZ) * 2 - 1;
                mpos.y = -((py - vT) / CUBE_SZ) * 2 + 1;
                ray.setFromCamera(mpos, cubeCamera);
                const hits = ray.intersectObjects(interactivePcs);
                if (hits.length > 0) {
                    hovPiece = hits[0].object;
                    hovPiece.material = hovPiece.userData.defaultMats.map(m => {
                        const h = m.clone(); h.color.setHex(0xbfdbfe); return h;
                    });
                    container.style.cursor = 'pointer';
                }
            }
        });

        container.addEventListener('pointerdown', () => {
            if (hovPiece) {
                const dir = hovPiece.userData.direction.clone();
                const dist = camera.position.distanceTo(controls.target);
                targetCamPos = controls.target.clone().add(dir.multiplyScalar(dist));
            }
        });

        const resizeObserver = new ResizeObserver(() => {
            const w = container.clientWidth;
            const h = container.clientHeight;
            if (w > 0 && h > 0) {
                camera.aspect = w / h;
                camera.updateProjectionMatrix();
                renderer.setSize(w, h);
            }
        });
        resizeObserver.observe(container);

        let animationId;
        function animate() {
            animationId = requestAnimationFrame(animate);

            if (targetCamPos) {
                camera.position.lerp(targetCamPos, 0.1);
                if (camera.position.distanceTo(targetCamPos) < 0.05) {
                    camera.position.copy(targetCamPos);
                    targetCamPos = null;
                }
            }

            const LERP = 0.15;
            for (const [name, target] of Object.entries(targetRotations)) {
                const bone = bones[name];
                if (bone) {
                    bone.rotation.x += (target.x - bone.rotation.x) * LERP;
                    bone.rotation.z += (target.z - bone.rotation.z) * LERP;
                }
            }

            controls.update();

            const cw = container.clientWidth;
            const ch = container.clientHeight;

            renderer.setViewport(0, 0, cw, ch);
            renderer.setScissor(0, 0, cw, ch);
            renderer.setScissorTest(true);
            renderer.clear();
            renderer.render(scene, camera);

            cubeCamera.position.copy(camera.position).sub(controls.target).normalize().multiplyScalar(5);
            cubeCamera.lookAt(0, 0, 0);

            const cvX = cw - CUBE_SZ - CUBE_PD;
            const cvY = ch - CUBE_SZ - CUBE_PD;
            renderer.setViewport(cvX, cvY, CUBE_SZ, CUBE_SZ);
            renderer.setScissor(cvX, cvY, CUBE_SZ, CUBE_SZ);
            renderer.clearDepth();
            renderer.render(cubeScene, cubeCamera);
        }
        animate();

        return () => {
            resizeObserver.disconnect();
            cancelAnimationFrame(animationId);
            renderer.dispose();
            if (container.contains(renderer.domElement)) {
                container.removeChild(renderer.domElement);
            }
        };
}
