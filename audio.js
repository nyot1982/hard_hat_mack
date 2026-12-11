import sdl from '@kmamal/sdl';
import fs from 'fs';
import pkg from 'wavefile';
const { WaveFile } = pkg;

let gameAudios = fs.readdirSync ("audio"),
    loading = gameAudios.length,
    loadingErrors = 0;

function loadAudios (dir)
{
    for (let gameAudio = 0; gameAudio < gameAudios.length; gameAudio++) gameAudios [gameAudio] = new audio (dir + "/" + gameAudios [gameAudio]);
}

class AudioMixer
{
    constructor (sampleRate = 44100, channels = 2)
    {
        this.sampleRate = sampleRate;
        this.channels = channels;
        this.activeSounds = [];
        this.masterVolume = 1.0;
        const devices = sdl.audio.playback.devices;
        if (!devices || devices.length === 0)
        {
            console.warn ('No audio devices available for playback.');
            this.device = null;
            return;
        }
        this.device = sdl.audio.playback.openDevice
        (
            devices [0],
            {
                channels: this.channels,
                frequency: this.sampleRate,
                format: 'f32'
            }
        );
        this.chunkFrames = 1024;
        this.chunkSamples = this.chunkFrames * this.channels;
        this.mixFloatBuffer = new Float32Array (this.chunkSamples);
        this.mixByteBuffer = Buffer.from
        (
            this.mixFloatBuffer.buffer,
            this.mixFloatBuffer.byteOffset,
            this.mixFloatBuffer.byteLength
        );
        this.device.play ();
        this.interval = setInterval
        (
            () => this.update (),
            10
        );
    }

    update ()
    {
        if (!this.device || this.device.closed) return;
        const targetQueuedBytes = this.mixByteBuffer.length * 3;
        while (this.device.queued < targetQueuedBytes)
        {
            this.mixChunk ();
            this.device.putData (this.mixByteBuffer);
        }
    }

    mixChunk ()
    {
        this.mixFloatBuffer.fill (0);
        for (let i = this.activeSounds.length - 1; i >= 0; i--)
        {
            const instance = this.activeSounds [i];
            const samples = instance.audio.samples;
            const vol = instance.volume * this.masterVolume;
            for (let s = 0; s < this.chunkSamples; s++)
            {
                if (instance.position >= samples.length)
                {
                    if (instance.loop) instance.position = 0;
                    else
                    {
                        this.activeSounds.splice (i, 1);
                        break;
                    }
                }
                this.mixFloatBuffer [s] += samples [instance.position++] * vol;
            }
        }
        for (let s = 0; s < this.chunkSamples; s++)
        {
            if (this.mixFloatBuffer [s] > 1.0) this.mixFloatBuffer [s] = 1.0;
            else if (this.mixFloatBuffer [s] < -1.0) this.mixFloatBuffer [s] = -1.0;
        }
    }

    play
    (
        audioObj,
        {
            volume = 1.0,
            loop = false
        } = {}
    )
    {
        if (!this.device || !audioObj.loaded) return null;
        const instance =
        {
            audio: audioObj,
            position: 0,
            volume,
            loop
        };
        this.activeSounds.push (instance);
        return instance;
    }

    stop (instance)
    {
        const index = this.activeSounds.indexOf (instance);
        if (index !== -1) this.activeSounds.splice (index, 1);
    }

    close ()
    {
        clearInterval (this.interval);
        if (this.device && !this.device.closed) this.device.close ();
    }
}

class audio
{
    constructor (source)
    {
        this.source = source;
        this.loaded = false;
        let color = "red";
        fs.readFile
        (
            this.source,
            (error, data) =>
            {
                if (error)
                {
                    console.error ('Error reading file:', error.message + '.');
                    loadingErrors++;
                }
                else
                {
                    try
                    {
                        const wav = new WaveFile (data);
                        wav.toBitDepth ('32f');
                        if (wav.fmt.sampleRate !== mixer.sampleRate) wav.toSampleRate (mixer.sampleRate);
                        const rawSamples = wav.getSamples (true, Float32Array);
                        this.durationMs = Math.round (rawSamples.length / wav.fmt.numChannels / wav.fmt.sampleRate * 1000);
                        if (wav.fmt.numChannels === 1 && mixer.channels === 2)
                        {
                            this.samples = new Float32Array (rawSamples.length * 2);
                            for (let i = 0; i < rawSamples.length; i++)
                            {
                                this.samples [i * 2] = rawSamples [i];
                                this.samples [i * 2 + 1] = rawSamples [i];
                            }
                        }
                        else this.samples = rawSamples;
                        if (this.samples.length === 0)
                        {
                            console.error ('Error loading audio:', this.source + '.');
                            color = "red";
                            loadingErrors++;
                        }
                        else
                        {
                            color = "#00FF00";
                            this.loaded = true;
                        }
                    }
                    catch (error)
                    {
                        console.error ('Error parsing WAV:', this.source, error.message);
                        color = "red";
                        loadingErrors++;
                    }
                }
                if (color == "red") console.error ("Error:", this.source);
                else console.info (this.source);
                loading--;
                if (loading == 0)
                {
                    const audiointro = gameAudios [8].play ();
                    console.info ("gameAudios [8].durationMs:", gameAudios [8].durationMs);
                    setTimeout
                    (
                        () =>
                        {
                            mixer.stop (audiointro);
                        },
                        (gameAudios [8].durationMs - 1000)
                    );
                    setTimeout
                    (
                        () =>
                        {
                            mixer.close ();
                        },
                        (gameAudios [8].durationMs)
                    );
                }
            }
        );
    }

    play (options = {})
    {
        if (!this.loaded)
        {
            console.warn ('Audio not loaded yet:', this.source);
            return null;
        }
        return mixer.play (this, options);
    }
}

const mixer = new AudioMixer (44100, 2);
loadAudios ('audio');