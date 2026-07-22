require("dotenv").config();

const {
    Client,
    GatewayIntentBits,
    REST,
    Routes,
    SlashCommandBuilder,
    PermissionFlagsBits,
    EmbedBuilder
} = require("discord.js");

const {
    joinVoiceChannel,
    createAudioPlayer,
    createAudioResource,
    AudioPlayerStatus,
    NoSubscriberBehavior
} = require("@discordjs/voice");


const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildMessages
    ]
});


const QUEUE_CHANNEL_ID = process.env.QUEUE_CHANNEL_ID;

let activeGuilds = new Set();
let queueEnabled = true;



client.once("clientReady", async () => {

    console.log("--------------------------------");
    console.log(`✅ Logged in as ${client.user.tag}`);
    console.log("--------------------------------");


    const commands = [
        new SlashCommandBuilder()
            .setName("queuetts")
            .setDescription("Enable or disable queue TTS.")
            .addBooleanOption(option =>
                option
                    .setName("enabled")
                    .setDescription("Enable or disable announcements")
                    .setRequired(true)
            )
            .setDefaultMemberPermissions(
                PermissionFlagsBits.ManageGuild
            )
            .toJSON()
    ];


    const rest = new REST({ version: "10" })
        .setToken(process.env.TOKEN);


    try {

        await rest.put(
            Routes.applicationCommands(client.user.id),
            {
                body: commands
            }
        );

        console.log("✅ Slash command registered.");

    } catch (error) {

        console.log(
            "❌ Slash command error:",
            error
        );

    }

});



// Slash command
client.on("interactionCreate", async interaction => {

    if (!interaction.isChatInputCommand()) return;

    if (interaction.commandName !== "queuetts") return;


    queueEnabled =
        interaction.options.getBoolean("enabled");


    await interaction.reply({

        content: queueEnabled
            ? "✅ Queue TTS enabled."
            : "⛔ Queue TTS disabled.",

        ephemeral: true

    });

});



// Detect VC joins
client.on("voiceStateUpdate", async (oldState, newState) => {


    if (!queueEnabled) return;


    const member = newState.member;


    // Ignore bots
    if (!member || member.user.bot) return;


    // Only new joins
    if (oldState.channelId) return;


    // Only queue channel
    if (newState.channelId !== QUEUE_CHANNEL_ID) return;


    const guild = newState.guild;
    const channel = newState.channel;


    console.log(
        `🎧 ${member.user.tag} joined queue`
    );



    // Send embed in VC chat
    try {

        const voiceChannel =
            await guild.channels.fetch(
                QUEUE_CHANNEL_ID
            );


        if (
            voiceChannel &&
            voiceChannel.isTextBased()
        ) {


            const embed = new EmbedBuilder()

                .setTitle("🎧 Queue Joined")

                .setDescription(
                    `${member} has joined the waiting room.`
                )

                .addFields(
                    {
                        name: "User",
                        value: member.user.tag,
                        inline: true
                    },
                    {
                        name: "Status",
                        value: "Waiting",
                        inline: true
                    }
                )

                .setTimestamp()

                .setFooter({
                    text: "Queue System"
                });



            await voiceChannel.send({
                embeds: [embed]
            });


        }


    } catch(error) {

        console.log(
            "⚠️ Embed message failed:",
            error.message
        );

    }




    if (activeGuilds.has(guild.id)) {

        console.log(
            "⏳ Already playing"
        );

        return;

    }



    activeGuilds.add(guild.id);


    let connection;



    try {


        connection = joinVoiceChannel({

            channelId: channel.id,

            guildId: guild.id,

            adapterCreator:
                guild.voiceAdapterCreator,

            selfDeaf: false

        });



        const player = createAudioPlayer({

            behaviors: {

                noSubscriber:
                    NoSubscriberBehavior.Play

            }

        });



        const resource = createAudioResource(
            "./sounds/queue.mp3"
        );



        connection.subscribe(player);


        player.play(resource);



        console.log(
            "🔊 Playing announcement"
        );



        player.on(
            AudioPlayerStatus.Playing,
            () => {

                console.log(
                    "▶️ Audio started"
                );

            }
        );



        player.on(
            AudioPlayerStatus.Idle,
            () => {


                console.log(
                    "✅ Audio finished"
                );



                setTimeout(() => {


                    try {

                        connection.destroy();

                    } catch {}



                    activeGuilds.delete(
                        guild.id
                    );



                    console.log(
                        "👋 Left VC"
                    );


                }, 3000);


            }
        );



        player.on(
            "error",
            error => {


                console.log(
                    "❌ Audio error:",
                    error
                );


                try {

                    connection.destroy();

                } catch {}


                activeGuilds.delete(
                    guild.id
                );


            }
        );



    } catch(error) {


        console.log(
            "❌ Voice connection error:",
            error
        );



        try {

            if(connection) {
                connection.destroy();
            }

        } catch {}



        activeGuilds.delete(
            guild.id
        );


    }


});



client.login(process.env.TOKEN);
