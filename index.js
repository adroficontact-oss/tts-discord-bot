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

        GatewayIntentBits.GuildMessages,

        GatewayIntentBits.MessageContent

    ]

});



const QUEUE_CHANNEL_ID = process.env.QUEUE_CHANNEL_ID;

const LOG_CHANNEL_ID = process.env.LOG_CHANNEL_ID;



let activeGuilds = new Set();

let queueEnabled = true;


// Stores queue embeds
let queueMessages = [];




// Logging system

async function sendLog(guild, embed) {

    try {

        if (!LOG_CHANNEL_ID)
            return;


        const channel =
            await guild.channels.fetch(
                LOG_CHANNEL_ID
            );


        if (
            channel &&
            channel.isTextBased()
        ) {

            await channel.send({

                embeds: [
                    embed
                ]

            });

        }


    } catch(error) {


        console.log(
            "⚠️ Log error:",
            error.message
        );


    }

}







client.once("clientReady", async () => {


    console.log("--------------------------------");
    console.log(`✅ Logged in as ${client.user.tag}`);
    console.log("--------------------------------");



    const commands = [



        new SlashCommandBuilder()

            .setName("queuetts")

            .setDescription(
                "Enable or disable queue TTS."
            )

            .addBooleanOption(option =>

                option

                .setName("enabled")

                .setDescription(
                    "Enable or disable announcements"
                )

                .setRequired(true)

            )

            .setDefaultMemberPermissions(
                PermissionFlagsBits.ManageGuild
            )

            .toJSON(),




        new SlashCommandBuilder()

            .setName("claim")

            .setDescription(
                "Claim waiting users."
            )

            .setDefaultMemberPermissions(
                PermissionFlagsBits.Administrator
            )

            .toJSON()



    ];





    const rest =
        new REST({
            version:"10"
        })

        .setToken(
            process.env.TOKEN
        );




    try {


        await rest.put(

            Routes.applicationCommands(
                client.user.id
            ),

            {
                body: commands
            }

        );


        console.log(
            "✅ Slash commands registered."
        );


    } catch(error) {


        console.log(
            "❌ Command error:",
            error
        );


    }


});







// Slash Commands

client.on(
"interactionCreate",
async interaction => {


    if(!interaction.isChatInputCommand())
        return;



    if(
        interaction.commandName === "queuetts"
    ) {


        queueEnabled =
            interaction.options.getBoolean(
                "enabled"
            );



        await interaction.reply({

            content:

            queueEnabled

            ? "✅ Queue TTS enabled."

            : "⛔ Queue TTS disabled.",


            ephemeral:true

        });




        await sendLog(

            interaction.guild,


            new EmbedBuilder()

            .setTitle(
                "⚙️ Queue TTS Changed"
            )

            .setDescription(
                `${interaction.user} changed Queue TTS status.`
            )

            .addFields({

                name:"Status",

                value:
                queueEnabled
                ? "Enabled"
                : "Disabled",

                inline:true

            })

            .setTimestamp()

        );



    }
// Claim command

    if(
        interaction.commandName === "claim"
    ) {


        let updated = 0;



        for(const data of queueMessages) {


            try {


                const oldEmbed =
                    data.message.embeds[0];


                if(!oldEmbed)
                    continue;



                const embed =
                    EmbedBuilder.from(
                        oldEmbed
                    );



                embed.spliceFields(

                    1,

                    1,

                    {

                        name:"Status",

                        value:
                        `🟢 Claimed by ${interaction.user}`,

                        inline:true

                    }

                );



                await data.message.edit({

                    embeds:[
                        embed
                    ]

                });



                updated++;



            } catch(error) {


                console.log(
                    "Claim error:",
                    error.message
                );


            }


        }





        await interaction.reply({

            content:
            `✅ Updated ${updated} queue embed(s).`,

            ephemeral:true

        });





        await sendLog(

            interaction.guild,


            new EmbedBuilder()

            .setTitle(
                "🎟️ Queue Claimed"
            )

            .setDescription(
                `${interaction.user} claimed the queue.`
            )

            .addFields({

                name:"Updated Embeds",

                value:
                `${updated}`,

                inline:true

            })

            .setTimestamp()

        );



    }



});











// ! Commands

client.on(
"messageCreate",
async message => {



    if(message.author.bot)
        return;



    if(!message.content.startsWith("!"))
        return;



    const command =
        message.content
        .slice(1)
        .toLowerCase();




    if(command === "help") {



        const embed =
            new EmbedBuilder()


            .setTitle(
                "📋 Queue Bot Commands"
            )


            .setDescription(
                "Available commands:"
            )


            .addFields(

                {

                    name:"📌 Prefix Commands",

                    value:
                    "`!help`\nShows this menu."

                },


                {

                    name:"⚙️ Slash Commands",

                    value:

                    "`/queuetts`\nEnable or disable queue TTS.\n\n" +

                    "`/claim`\nClaim waiting users."

                }

            )


            .setTimestamp()


            .setFooter({

                text:
                "Queue System"

            });




        await message.reply({

            embeds:[
                embed
            ]

        });


    }



});











// VC Queue Detection

client.on(
"voiceStateUpdate",
async(oldState,newState)=>{



    if(!queueEnabled)
        return;



    const member =
        newState.member;



    if(
        !member ||
        member.user.bot
    )
        return;




    if(oldState.channelId)
        return;



    if(
        newState.channelId !==
        QUEUE_CHANNEL_ID
    )
        return;





    const guild =
        newState.guild;



    const channel =
        newState.channel;




    console.log(
        `🎧 ${member.user.tag} joined queue`
    );




    await sendLog(

        guild,


        new EmbedBuilder()

        .setTitle(
            "🎧 User Joined Queue"
        )

        .setDescription(
            `${member} joined the waiting room.`
        )

        .addFields({

            name:"User",

            value:
            member.user.tag,

            inline:true

        })

        .setTimestamp()

    );







    try {


        const voiceChannel =
            await guild.channels.fetch(
                QUEUE_CHANNEL_ID
            );



        if(
            voiceChannel &&
            voiceChannel.isTextBased()
        ) {



            const embed =
                new EmbedBuilder()


                .setTitle(
                    "🎧 Queue Joined"
                )


                .setDescription(
                    `${member} has joined the waiting room.`
                )


                .addFields(

                    {

                        name:"User",

                        value:
                        member.user.tag,

                        inline:true

                    },


                    {

                        name:"Status",

                        value:
                        "Waiting",

                        inline:true

                    }

                )


                .setTimestamp()


                .setFooter({

                    text:
                    "Queue System"

                });




            const sent =
                await voiceChannel.send({

                    embeds:[
                        embed
                    ]

                });




            queueMessages.push({

                user:
                member.id,

                message:
                sent

            });


        }



    } catch(error) {


        console.log(
            "Embed error:",
            error.message
        );


    }







    if(activeGuilds.has(guild.id)) {


        console.log(
            "⏳ Already playing"
        );


        return;


    }



    activeGuilds.add(
        guild.id
    );



    let connection;



    try {


        connection =
            joinVoiceChannel({

                channelId:
                channel.id,


                guildId:
                guild.id,


                adapterCreator:
                guild.voiceAdapterCreator,


                selfDeaf:false


            });




        const player =
            createAudioPlayer({

                behaviors:{

                    noSubscriber:
                    NoSubscriberBehavior.Play

                }

            });




        const resource =
            createAudioResource(
                "./sounds/queue.mp3"
            );




        connection.subscribe(
            player
        );


        player.play(
            resource
        );



        console.log(
            "🔊 Playing announcement"
        );




        await sendLog(

            guild,

            new EmbedBuilder()

            .setTitle(
                "🔊 TTS Started"
            )

            .setDescription(
                "Queue announcement started playing."
            )

            .setTimestamp()

        );




        player.on(

            AudioPlayerStatus.Idle,

            ()=>{


                setTimeout(()=>{


                    try{

                        connection.destroy();

                    }catch{}




                    activeGuilds.delete(
                        guild.id
                    );



                    console.log(
                        "👋 Left VC"
                    );



                },3000);


            }

        );





        player.on(

            "error",

            error=>{


                console.log(
                    "❌ Audio error:",
                    error
                );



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



        activeGuilds.delete(
            guild.id
        );


    }



});





client.login(
    process.env.TOKEN
);
