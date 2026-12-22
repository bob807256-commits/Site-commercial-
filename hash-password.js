const readline = require('readline');
const bcrypt = require('bcryptjs');
const rl = readline.createInterface({input:process.stdin,output:process.stdout});
rl.question('Mot de passe administrateur (12 caractères minimum) : ', async (password)=>{rl.close();if(password.length<12){console.error('Mot de passe trop court.');process.exit(1);}console.log('\nADMIN_PASSWORD_HASH='+await bcrypt.hash(password,12));});
