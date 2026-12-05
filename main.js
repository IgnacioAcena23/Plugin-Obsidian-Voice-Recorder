const { Plugin, Modal, Notice, MarkdownView } = require('obsidian');
const fs = require('fs');
const path = require('path');

class ConfirmarDescarteModal extends Modal {
	constructor(app, onConfirm) {
		super(app);
		this.onConfirm = onConfirm;
	}

	onOpen() {
		const { contentEl } = this;
		contentEl.createEl('h3', { text: '¿Descartar grabación actual?' });
		contentEl.createEl('p', {
			text: 'Se eliminará el archivo temporal grabado hasta este momento. Esta acción no se puede deshacer.'
		});

		const btnContainer = contentEl.createDiv({ cls: 'grabadora-modal-botones' });

		const cancelBtn = btnContainer.createEl('button', { text: 'Seguir grabando' });
		cancelBtn.onclick = () => this.close();

		const confirmBtn = btnContainer.createEl('button', {
			text: 'Eliminar grabación',
			cls: 'mod-warning'
		});
		confirmBtn.onclick = () => {
			this.close();
			this.onConfirm();
		};
	}

	onClose() {
		this.contentEl.empty();
	}
}

class NombrarGrabacionModal extends Modal {
	constructor(app, defaultName, onSave) {
		super(app);
		this.defaultName = defaultName;
		this.onSave = onSave;
		this.saved = false;
	}

	onOpen() {
		const { contentEl } = this;
		contentEl.createEl('h3', { text: 'Guardar grabación' });
		contentEl.createEl('p', { text: 'Nombre del archivo (se guardará en la carpeta "Grabaciones"):' });

		const input = contentEl.createEl('input', {
			type: 'text',
			value: this.defaultName,
			cls: 'grabadora-modal-input'
		});

		input.focus();
		input.select();

		const submit = () => {
			const finalName = input.value.trim() || this.defaultName;
			this.saved = true;
			this.close();
			this.onSave(finalName);
		};

		input.addEventListener('keydown', (e) => {
			if (e.key === 'Enter') {
				e.preventDefault();
				submit();
			}
		});

		const btnContainer = contentEl.createDiv({ cls: 'grabadora-modal-botones' });
		const saveBtn = btnContainer.createEl('button', {
			text: 'Guardar',
			cls: 'mod-cta'
		});
		saveBtn.onclick = submit;
	}

	onClose() {
		if (!this.saved) {
			this.onSave(this.defaultName);
		}
		this.contentEl.empty();
	}
}

module.exports = class GrabadoraAvanzadaPlugin extends Plugin {
	async onload() {
		this.mediaRecorder = null;
		this.audioStream = null;
		this.writeStream = null;
		this.tempVaultPath = null;
		this.tempFullPath = null;
		this.isRecording = false;
		this.isPaused = false;
		this.elapsedSeconds = 0;
		this.timerInterval = null;
		this.popoverEl = null;
		this.timerEl = null;
		this.playPauseBtnEl = null;

		this.ribbonIconEl = this.addRibbonIcon('mic', 'Iniciar grabación', () => {
			if (!this.isRecording) {
				this.iniciarGrabacion();
			} else {
				this.togglePopover();
			}
		});

		this.registerDomEvent(document, 'click', (evt) => {
			if (
				this.popoverEl &&
				!this.popoverEl.contains(evt.target) &&
				!this.ribbonIconEl.contains(evt.target)
			) {
				this.cerrarPopover();
			}
		});
	}

	onunload() {
		this.limpiarRecursos(false);
	}

	obtenerRutaAbsoluta(rutaRelativaBoveda) {
		const basePath = this.app.vault.adapter.getBasePath();
		return path.join(basePath, rutaRelativaBoveda);
	}

	async asegurarCarpetaGrabaciones() {
		const carpeta = 'Grabaciones';
		if (!this.app.vault.getAbstractFileByPath(carpeta)) {
			await this.app.vault.createFolder(carpeta);
		}
		return carpeta;
	}

	async iniciarGrabacion() {
		try {
			const carpeta = await this.asegurarCarpetaGrabaciones();
			this.audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });

			const ahora = new Date();
			const pad = (n) => String(n).padStart(2, '0');
			const selloTiempo = `${ahora.getFullYear()}-${pad(ahora.getMonth() + 1)}-${pad(ahora.getDate())}_${pad(ahora.getHours())}-${pad(ahora.getMinutes())}-${pad(ahora.getSeconds())}`;

			// Archivo activo en disco desde el segundo 0 para evitar pérdida por reinicios
			this.tempVaultPath = `${carpeta}/REC_EN_CURSO_${selloTiempo}.webm`;
			this.tempFullPath = this.obtenerRutaAbsoluta(this.tempVaultPath);
			this.writeStream = fs.createWriteStream(this.tempFullPath);

			this.elapsedSeconds = 0;
			this.isRecording = true;
			this.isPaused = false;

			const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
				? 'audio/webm;codecs=opus'
				: 'audio/webm';

			this.mediaRecorder = new MediaRecorder(this.audioStream, { mimeType });

			this.mediaRecorder.ondataavailable = async (event) => {
				if (event.data && event.data.size > 0 && this.writeStream && !this.writeStream.destroyed) {
					const arrayBuffer = await event.data.arrayBuffer();
					this.writeStream.write(Buffer.from(arrayBuffer));
				}
			};

			// Escribe bloques en disco cada 2 segundos
			this.mediaRecorder.start(2000);
			this.iniciarCronometro();
			this.actualizarEstadoRibbon();
			new Notice('Grabación iniciada (guardado continuo activo)');
		} catch (err) {
			console.error('Error al iniciar la grabación:', err);
			new Notice('No se pudo iniciar la grabación. Revisa los permisos del micrófono.');
			this.limpiarRecursos(true);
		}
	}

	iniciarCronometro() {
		this.detenerCronometro();
		this.timerInterval = window.setInterval(() => {
			if (this.isRecording && !this.isPaused) {
				this.elapsedSeconds++;
				if (this.timerEl) {
					this.timerEl.setText(this.formatearTiempo(this.elapsedSeconds));
				}
			}
		}, 1000);
	}

	detenerCronometro() {
		if (this.timerInterval) {
			clearInterval(this.timerInterval);
			this.timerInterval = null;
		}
	}

	formatearTiempo(totalSegundos) {
		const hrs = Math.floor(totalSegundos / 3600);
		const mins = Math.floor((totalSegundos % 3600) / 60);
		const secs = totalSegundos % 60;
		const pad = (n) => String(n).padStart(2, '0');
		return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
	}

	actualizarEstadoRibbon() {
		this.ribbonIconEl.removeClass('grabadora-ribbon-activa', 'grabadora-ribbon-pausada');
		if (!this.isRecording) {
			this.ribbonIconEl.setAttribute('aria-label', 'Iniciar grabación');
		} else if (this.isPaused) {
			this.ribbonIconEl.addClass('grabadora-ribbon-pausada');
			this.ribbonIconEl.setAttribute('aria-label', 'Grabación pausada (clic para controles)');
		} else {
			this.ribbonIconEl.addClass('grabadora-ribbon-activa');
			this.ribbonIconEl.setAttribute('aria-label', 'Grabando... (clic para controles)');
		}
	}

	togglePopover() {
		if (this.popoverEl) {
			this.cerrarPopover();
		} else {
			this.abrirPopover();
		}
	}

	abrirPopover() {
		if (this.popoverEl) return;

		const rect = this.ribbonIconEl.getBoundingClientRect();
		this.popoverEl = document.body.createDiv({ cls: 'grabadora-popover' });

		this.popoverEl.style.left = `${rect.right + 10}px`;
		this.popoverEl.style.top = `${rect.top + rect.height / 2}px`;
		this.popoverEl.style.transform = 'translateY(-50%)';

		const controlesEl = this.popoverEl.createDiv({ cls: 'grabadora-controles' });

		this.playPauseBtnEl = controlesEl.createEl('button', {
			cls: 'grabadora-btn',
			attr: { 'aria-label': this.isPaused ? 'Reanudar' : 'Pausar' }
		});
		this.actualizarIconoPlayPause();
		this.playPauseBtnEl.onclick = (e) => {
			e.stopPropagation();
			this.alternarPausa();
		};

		const stopBtn = controlesEl.createEl('button', {
			cls: 'grabadora-btn',
			attr: { 'aria-label': 'Detener y guardar' }
		});
		stopBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="4" width="16" height="16" rx="2"/></svg>`;
		stopBtn.onclick = (e) => {
			e.stopPropagation();
			this.detenerYGuardar();
		};

		const discardBtn = controlesEl.createEl('button', {
			cls: 'grabadora-btn grabadora-btn-descartar',
			attr: { 'aria-label': 'Descartar grabación' }
		});
		discardBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
		discardBtn.onclick = (e) => {
			e.stopPropagation();
			this.solicitarDescarte();
		};

		this.timerEl = this.popoverEl.createDiv({
			cls: 'grabadora-timer',
			text: this.formatearTiempo(this.elapsedSeconds)
		});
	}

	actualizarIconoPlayPause() {
		if (!this.playPauseBtnEl) return;
		if (this.isPaused) {
			this.playPauseBtnEl.setAttribute('aria-label', 'Reanudar grabación');
			this.playPauseBtnEl.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><polygon points="6,4 20,12 6,20"/></svg>`;
		} else {
			this.playPauseBtnEl.setAttribute('aria-label', 'Pausar grabación');
			this.playPauseBtnEl.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>`;
		}
	}

	cerrarPopover() {
		if (this.popoverEl) {
			this.popoverEl.remove();
			this.popoverEl = null;
			this.timerEl = null;
			this.playPauseBtnEl = null;
		}
	}

	alternarPausa() {
		if (!this.mediaRecorder || !this.isRecording) return;

		if (this.isPaused) {
			this.mediaRecorder.resume();
			this.isPaused = false;
		} else {
			this.mediaRecorder.pause();
			this.isPaused = true;
		}
		this.actualizarIconoPlayPause();
		this.actualizarEstadoRibbon();
	}

	solicitarDescarte() {
		this.cerrarPopover();
		new ConfirmarDescarteModal(this.app, () => {
			this.limpiarRecursos(true);
			new Notice('Grabación descartada y archivo temporal eliminado.');
		}).open();
	}

	detenerYGuardar() {
		if (!this.mediaRecorder) return;
		this.cerrarPopover();

		const rutaTemporalActual = this.tempFullPath;

		this.mediaRecorder.onstop = () => {
			if (this.writeStream) {
				this.writeStream.end(() => {
					this.limpiarRecursos(false);

					const ahora = new Date();
					const pad = (n) => String(n).padStart(2, '0');
					const nombreDefault = `Grabación ${ahora.getFullYear()}-${pad(ahora.getMonth() + 1)}-${pad(ahora.getDate())} ${pad(ahora.getHours())}-${pad(ahora.getMinutes())}-${pad(ahora.getSeconds())}`;

					new NombrarGrabacionModal(this.app, nombreDefault, async (nombreElegido) => {
						await this.renombrarEInsertar(rutaTemporalActual, nombreElegido);
					}).open();
				});
			}
		};

		this.mediaRecorder.stop();
	}

	async renombrarEInsertar(rutaOrigenAbsoluta, nombreBase) {
		try {
			const carpeta = await this.asegurarCarpetaGrabaciones();
			const nombreLimpio = nombreBase.replace(/[\\/:*?"<>|]/g, '-');
			let rutaFinalBoveda = `${carpeta}/${nombreLimpio}.webm`;

			let contador = 1;
			while (fs.existsSync(this.obtenerRutaAbsoluta(rutaFinalBoveda))) {
				rutaFinalBoveda = `${carpeta}/${nombreLimpio} (${contador}).webm`;
				contador++;
			}

			const rutaDestinoAbsoluta = this.obtenerRutaAbsoluta(rutaFinalBoveda);
			fs.renameSync(rutaOrigenAbsoluta, rutaDestinoAbsoluta);

			const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
			if (activeView) {
				const editor = activeView.editor;
				const cursor = editor.getCursor();
				editor.replaceRange(`![[${rutaFinalBoveda}]]\n`, cursor);
			}

			new Notice(`Audio guardado en ${rutaFinalBoveda}`);
		} catch (err) {
			console.error('Error al renombrar el archivo de audio:', err);
			new Notice('El audio se conservó en la carpeta Grabaciones con su nombre temporal.');
		}
	}

	limpiarRecursos(borrarArchivoTemporal) {
		this.detenerCronometro();
		this.cerrarPopover();

		if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
			try {
				this.mediaRecorder.stop();
			} catch (e) {}
		}

		if (this.writeStream) {
			try {
				this.writeStream.end();
			} catch (e) {}
			this.writeStream = null;
		}

		if (borrarArchivoTemporal && this.tempFullPath && fs.existsSync(this.tempFullPath)) {
			try {
				fs.unlinkSync(this.tempFullPath);
			} catch (e) {}
		}

		if (this.audioStream) {
			this.audioStream.getTracks().forEach((track) => track.stop());
			this.audioStream = null;
		}

		this.mediaRecorder = null;
		this.tempVaultPath = null;
		this.tempFullPath = null;
		this.isRecording = false;
		this.isPaused = false;
		this.elapsedSeconds = 0;
		this.actualizarEstadoRibbon();
	}
};