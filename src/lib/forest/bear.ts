import * as THREE from 'three';
import { easeInOut, smoothstep, terrainHeight } from './terrain.ts';

// "Experience bij!": a bear lumbers out of the woods, rears up, rips the
// speaker's sign off its tree and carries it off. Built from primitives so it
// matches the rest of the low-poly forest.

const SCALE = 1.2;
const HIP_Y = 0.72;
const LEG_LEN = 0.72;
/** How far the bear rears back (radians) when it stands up. */
const REAR = 1.25;

const FUR = '#5b3a24';
const MUZZLE = '#a77a52';
const DARK = '#1b1410';
const HAT_RED = '#c8202a';
const HAT_TRIM = '#f4f4f0';

// Timeline (seconds)
const T_ARRIVE = 2.0;
const T_REARED = T_ARRIVE + 0.5;
const T_RIP = T_REARED + 1.1;
const T_DOWN = T_RIP + 0.5;
const T_GONE = T_DOWN + 2.4;

/** Pitch of the sign while it's dragged off (top in the jaws, bottom trailing). */
const DRAG_TILT = -1.15;

const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();

class BearModel {
	readonly root = new THREE.Group();
	readonly hips = new THREE.Group();
	readonly head = new THREE.Group();
	readonly mouth = new THREE.Object3D();
	readonly frontLegs: THREE.Group[] = [];
	readonly backLegs: THREE.Group[] = [];
	private disposables: { dispose(): void }[] = [];

	constructor(santaHat = false) {
		const fur = new THREE.MeshStandardMaterial({ color: FUR, roughness: 1, flatShading: true });
		const muzzle = new THREE.MeshStandardMaterial({
			color: MUZZLE,
			roughness: 1,
			flatShading: true
		});
		const dark = new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.4 });
		const ball = new THREE.IcosahedronGeometry(1, 1);
		const leg = new THREE.CylinderGeometry(0.15, 0.12, LEG_LEN, 7);
		leg.translate(0, -LEG_LEN / 2, 0);
		this.disposables.push(fur, muzzle, dark, ball, leg);

		const blob = (
			parent: THREE.Object3D,
			mat: THREE.Material,
			pos: [number, number, number],
			scale: [number, number, number]
		) => {
			const m = new THREE.Mesh(ball, mat);
			m.position.set(...pos);
			m.scale.set(...scale);
			m.castShadow = true;
			parent.add(m);
			return m;
		};

		// Hips pivot at the rear of the body; the body runs along +z from it.
		this.hips.position.y = HIP_Y;
		this.root.add(this.hips);
		blob(this.hips, fur, [0, 0.05, 0.7], [0.5, 0.48, 0.88]);
		blob(this.hips, fur, [0, 0.33, 1.05], [0.43, 0.34, 0.42]); // shoulder hump
		blob(this.hips, fur, [0, 0.12, -0.12], [0.11, 0.1, 0.1]); // tail

		this.head.position.set(0, 0.32, 1.52);
		this.hips.add(this.head);
		blob(this.head, fur, [0, 0, 0], [0.33, 0.3, 0.33]);
		blob(this.head, muzzle, [0, -0.08, 0.3], [0.16, 0.13, 0.2]);
		blob(this.head, dark, [0, -0.03, 0.49], [0.06, 0.045, 0.04]); // nose
		for (const s of [-1, 1]) {
			blob(this.head, fur, [s * 0.22, 0.24, -0.04], [0.1, 0.1, 0.06]);
			blob(this.head, dark, [s * 0.13, 0.08, 0.27], [0.035, 0.035, 0.035]);
		}
		this.mouth.position.set(0, -0.2, 0.42);
		this.head.add(this.mouth);
		if (santaHat) this.addSantaHat(ball);

		const addLeg = (x: number, z: number, list: THREE.Group[]) => {
			const pivot = new THREE.Group();
			pivot.position.set(x, -0.02, z);
			const m = new THREE.Mesh(leg, fur);
			m.castShadow = true;
			pivot.add(m);
			blob(pivot, fur, [0, -LEG_LEN + 0.02, 0.05], [0.15, 0.08, 0.19]); // paw
			this.hips.add(pivot);
			list.push(pivot);
		};
		for (const s of [-1, 1]) addLeg(s * 0.27, 1.22, this.frontLegs);
		for (const s of [-1, 1]) addLeg(s * 0.29, 0.22, this.backLegs);

		this.root.scale.setScalar(SCALE);
	}

	/** A floppy Santa hat perched between the ears, tip drooping back. */
	private addSantaHat(ball: THREE.BufferGeometry) {
		const red = new THREE.MeshStandardMaterial({
			color: HAT_RED,
			roughness: 0.9,
			flatShading: true
		});
		const trim = new THREE.MeshStandardMaterial({
			color: HAT_TRIM,
			roughness: 1,
			flatShading: true
		});
		const cone = new THREE.CylinderGeometry(0.1, 0.19, 0.26, 9);
		cone.translate(0, 0.13, 0);
		const tip = new THREE.CylinderGeometry(0.015, 0.1, 0.24, 9);
		tip.translate(0, 0.12, 0);
		const brim = new THREE.TorusGeometry(0.18, 0.055, 6, 14);
		brim.rotateX(Math.PI / 2);
		this.disposables.push(red, trim, cone, tip, brim);

		const hat = new THREE.Group();
		hat.position.set(0, 0.21, -0.03);
		hat.rotation.set(-0.3, 0, 0.12);
		this.head.add(hat);
		const mesh = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material) => {
			const m = new THREE.Mesh(geo, mat);
			m.castShadow = true;
			parent.add(m);
			return m;
		};
		mesh(hat, brim, trim);
		mesh(hat, cone, red);
		// The top half flops over backwards and to one side.
		const flop = new THREE.Group();
		flop.position.y = 0.25;
		flop.rotation.set(-1.0, 0, 0.35);
		hat.add(flop);
		mesh(flop, tip, red);
		const pom = mesh(flop, ball, trim);
		pom.position.y = 0.24;
		pom.scale.setScalar(0.065);
	}

	/** rear: 0 on all fours, 1 standing. gait: walk cycle phase; stride: 0–1. */
	pose(rear: number, gait: number, stride: number, t: number) {
		const r = rear * REAR;
		this.hips.rotation.x = -r;
		// Keep the hind legs planted while the body tips back.
		this.backLegs.forEach((l, i) => {
			l.rotation.x = r + Math.sin(gait + (i ? 0 : Math.PI)) * 0.45 * stride;
		});
		// Front legs swing while walking, then reach up and paw at the sign.
		this.frontLegs.forEach((l, i) => {
			const walk = Math.sin(gait + (i ? Math.PI : 0)) * 0.5 * stride;
			const paw = Math.sin(t * 14 + i * 2) * 0.25 * rear;
			l.rotation.x = walk - rear * 0.5 + paw;
		});
		this.head.rotation.x = r * 0.75 + Math.sin(gait * 2) * 0.04 * stride;
		this.hips.position.y = HIP_Y + Math.abs(Math.sin(gait)) * 0.04 * stride;
	}

	dispose() {
		for (const d of this.disposables) d.dispose();
	}
}

/**
 * One bear visit. `frame` is the station frame (+z toward the camera, board
 * at `boardPos`); `dir` is the side the trail is on (+1 = frame +x). The bear
 * takes `loot` (the board and anything hung from it) with it when it leaves.
 */
export class BearAttack {
	readonly done: Promise<void>;
	private bear: BearModel;
	private t = 0;
	private gait = 0;
	private resolve!: () => void;
	private finished = false;
	private carry: THREE.Group | null = null;
	private carryFrom = new THREE.Vector3();
	private carryFromQ = new THREE.Quaternion();
	private lootHome = new Map<
		THREE.Object3D,
		{ parent: THREE.Object3D; pos: THREE.Vector3; rot: THREE.Euler }
	>();
	private grabLocal: THREE.Vector3;
	private start: THREE.Vector3;
	private grab: THREE.Vector3;
	private exit: THREE.Vector3;
	private faceGrab: THREE.Vector3;

	constructor(
		private scene: THREE.Scene,
		private frame: THREE.Object3D,
		private boardPos: THREE.Vector3,
		private loot: THREE.Object3D[],
		/** Height of the board's top edge above `boardPos`, where the bear bites. */
		private gripY: number,
		dir: -1 | 1,
		/** Called the moment the sign comes off the tree. */
		private onRip: () => void = () => {},
		/**
		 * Called as the loot goes back where it came from, before the next frame
		 * draws, so the caller can hide it without it flashing into view.
		 */
		private onDone: () => void = () => {},
		santaHat = false
	) {
		this.bear = new BearModel(santaHat);
		this.done = new Promise((r) => (this.resolve = r));
		frame.updateMatrixWorld(true);
		const at = (x: number, z: number) => frame.localToWorld(new THREE.Vector3(x, 0, z));
		// In from across the trail, up beside the sign, then off behind the tree.
		this.start = at(dir * 9, -7);
		this.grabLocal = new THREE.Vector3(dir * 2.05, 0, 0.8);
		this.grab = at(this.grabLocal.x, this.grabLocal.z);
		this.faceGrab = at(0, 0.45);
		this.exit = at(dir * 2.4, -12);
		for (const o of loot) {
			this.lootHome.set(o, { parent: o.parent!, pos: o.position.clone(), rot: o.rotation.clone() });
		}

		this.bear.root.position.copy(this.start);
		this.scene.add(this.bear.root);
	}

	/** Returns false once the bear has wandered off. */
	update(dt: number): boolean {
		this.t += dt;
		const t = this.t;
		const root = this.bear.root;
		let rear = 0;
		let stride = 0;
		let carrying = 0;

		if (t < T_ARRIVE) {
			const e = easeInOut(t / T_ARRIVE);
			this.walk(this.start, this.grab, e);
			stride = 1 - smoothstep(0.85, 1, t / T_ARRIVE);
			// Swing round to face the sign over the last stretch.
			const turn = smoothstep(0.7, 1, t / T_ARRIVE);
			this.face(_p.copy(this.grab).lerp(this.start, -1), this.faceGrab, turn);
		} else if (t < T_RIP) {
			rear = smoothstep(T_ARRIVE, T_REARED, t);
			this.face(this.faceGrab, this.faceGrab, 1);
			// Tug: the sign rattles harder and harder on its nails.
			const tug = smoothstep(T_REARED - 0.2, T_RIP, t);
			const shake = tug * tug;
			for (const o of this.loot) {
				const home = this.lootHome.get(o)!;
				o.rotation.z = home.rot.z + Math.sin(t * 38) * 0.06 * shake;
				o.position.x = home.pos.x + Math.sin(t * 29) * 0.04 * shake;
			}
			root.position.copy(this.grab);
			this.hips.rotation.z = Math.sin(t * 9) * 0.06 * tug;
		} else if (t < T_GONE) {
			if (!this.carry) this.rip();
			const down = smoothstep(T_RIP, T_DOWN, t);
			rear = 1 - down;
			this.hips.rotation.z = 0;
			const leave = smoothstep(T_RIP + 0.15, T_GONE, t);
			const from = this.grab;
			this.walk(from, this.exit, leave * leave);
			stride = smoothstep(T_RIP + 0.15, T_DOWN + 0.3, t);
			this.face(this.faceGrab, this.exit, smoothstep(T_RIP + 0.1, T_DOWN + 0.2, t));
			// Swing the prize round into the bear's jaws: gripped by the top edge,
			// name toward the camera, dragging along behind.
			const c = this.carry!;
			const k = easeInOut(smoothstep(T_RIP, T_DOWN + 0.2, t));
			_q.setFromEuler(new THREE.Euler(DRAG_TILT, Math.PI, Math.sin(t * 7) * 0.08, 'YXZ'));
			const held = _p.set(0, -this.gripY, 0).applyQuaternion(_q).divideScalar(SCALE);
			c.position.lerpVectors(this.carryFrom, held, k);
			c.quaternion.slerpQuaternions(this.carryFromQ, _q, k);
			c.scale.setScalar(1 / SCALE);
			carrying = k;
		} else {
			this.finish();
			return false;
		}

		const ground = terrainHeight(root.position.x, root.position.z);
		root.position.y = ground - 0.05;
		this.bear.pose(rear, this.gait, stride, t);
		this.bear.head.rotation.x -= 0.35 * carrying;
		return true;
	}

	private get hips() {
		return this.bear.hips;
	}

	private walk(a: THREE.Vector3, b: THREE.Vector3, e: number) {
		const before = _p.copy(this.bear.root.position);
		this.bear.root.position.lerpVectors(a, b, e);
		const moved = Math.hypot(
			this.bear.root.position.x - before.x,
			this.bear.root.position.z - before.z
		);
		this.gait += moved * 3.2;
	}

	/** Yaw the bear to face from `a`'s heading toward `b`, blended by w. */
	private face(a: THREE.Vector3, b: THREE.Vector3, w: number) {
		const p = this.bear.root.position;
		const yawA = Math.atan2(a.x - p.x, a.z - p.z);
		const yawB = Math.atan2(b.x - p.x, b.z - p.z);
		let d = yawB - yawA;
		d = Math.atan2(Math.sin(d), Math.cos(d));
		if (Number.isFinite(yawA) && (Math.abs(a.x - p.x) > 1e-3 || Math.abs(a.z - p.z) > 1e-3)) {
			this.bear.root.rotation.y = yawA + d * w;
		}
	}

	private rip() {
		// Gather the board and everything hung from it around the board's center,
		// then hand that bundle to the bear.
		const bundle = new THREE.Group();
		bundle.position.copy(this.boardPos);
		this.frame.add(bundle);
		bundle.updateMatrixWorld(true);
		for (const o of this.loot) bundle.attach(o);
		this.bear.mouth.attach(bundle);
		this.carry = bundle;
		this.carryFrom.copy(bundle.position);
		this.carryFromQ.copy(bundle.quaternion);
		this.onRip();
	}

	private finish() {
		if (this.finished) return;
		this.finished = true;
		this.scene.remove(this.bear.root);
		this.bear.dispose();
		this.carry?.removeFromParent();
		for (const [o, home] of this.lootHome) {
			home.parent.add(o);
			o.position.copy(home.pos);
			o.rotation.copy(home.rot);
		}
		this.onDone();
		this.resolve();
	}

	/** Stop early (scene teardown). */
	cancel() {
		this.finish();
	}
}
